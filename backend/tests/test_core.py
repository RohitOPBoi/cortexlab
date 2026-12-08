import asyncio
from io import BytesIO
import json
import sys
from types import SimpleNamespace
import numpy as np
from PIL import Image
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from backend.core import (atlas, build_comparison, normalize_pair, preset, PRESET_COLORS,
                          regional_means, split_regions, synthetic_raw, ROOT)
from backend.images import decode_image, MAX_BYTES
from backend.main import ComparisonCache, create_app
from backend.models import CompareResponse, N_VERTICES

def png(color="red", size=(8,8)):
    out = BytesIO()
    Image.new("RGB", size, color).save(out, format="PNG")
    return out.getvalue()

def files(a=None, b=None):
    return {"design_a":("a.png", png() if a is None else a, "image/png"),
            "design_b":("b.png", png("blue") if b is None else b, "image/png")}

def test_joint_normalization_and_constant():
    a,b,low,high = normalize_pair([-2,2], [0,6])
    np.testing.assert_allclose(a,[0,.5])
    np.testing.assert_allclose(b,[.25,1])
    assert (low,high)==(-2,6)
    a,b,*_ = normalize_pair([7,7],[7,7])
    assert not a.any() and not b.any()
    a,b,*_ = normalize_pair([-1e308],[1e308])
    assert a[0]==0 and b[0]==1

@pytest.mark.parametrize("a,b", [([],[]), ([1],[1,2]), ([[1]],[[2]]), ([float("nan")],[1]), ([1],[float("inf")])])
def test_reject_invalid_arrays(a,b):
    with pytest.raises(ValueError):
        normalize_pair(a,b)

def test_regions_split_unmapped_and_equal_weight():
    mapping=split_regions({"front": [0,1,4], "pariet": [2,5]}, 8)
    assert mapping=={"L:front":[0,1],"R:front":[4],"L:pariet":[2],"R:pariet":[5]}
    rows=regional_means(np.arange(8)/8, mapping)
    assert rows[0]["mean"]==.0625
    assert len(atlas())==148
    assert sum(map(len,atlas().values()))==18715
    from backend.core import composites
    rows=[{"label":"front", "mean":0}, {"label":"pariet", "mean":1},
          {"label":"orbital", "mean":.2},{"label":"insula", "mean":.3}]
    assert composites(rows)["focus"]==.5

@pytest.mark.parametrize("mapping", [{"x":[-1]}, {"x":[8]}, {"x":[0,0]}, {"x":[0],"y":[0]}, {"x":[True]}])
def test_bad_atlas(mapping):
    with pytest.raises(ValueError):
        split_regions(mapping,8)

def test_comparison_polarity_raw_preserved_swap_and_zero():
    a,b=np.arange(N_VERTICES)/N_VERTICES, np.ones(N_VERTICES)*.4
    result=build_comparison(a,b)
    swapped=build_comparison(b,a)
    np.testing.assert_array_equal(result.design_a.vertex_activations,a)
    np.testing.assert_allclose(result.difference.signed_vertex_deltas,-np.array(swapped.difference.signed_vertex_deltas))
    for key,value in result.difference.signed_region_deltas.items():
        assert value==pytest.approx(-swapped.difference.signed_region_deltas[key])
    zero=build_comparison(a,a)
    assert not any(zero.difference.signed_vertex_deltas)
    assert zero.interpretation.preferred_design=="INCONCLUSIVE"
    with pytest.raises(ValueError):
        build_comparison([0],[0])

@pytest.mark.parametrize("name", PRESET_COLORS)
def test_presets_match_checked_in_fixtures(name):
    result=preset(name)
    path=ROOT / "frontend/public/presets" / name / "comparison.json"
    assert CompareResponse.model_validate_json(path.read_text())==result
    assert result.provenance=="synthetic_demo"
    assert len(result.design_a.vertex_activations)==N_VERTICES
    assert result==preset(name)

def test_schema_rejects_nonfinite_and_extra_fields():
    data=preset("landing").model_dump()
    data["design_a"]["vertex_activations"][0]=float("nan")
    with pytest.raises(ValidationError):
        CompareResponse.model_validate(data)
    data=preset("landing").model_dump()
    data["invented"]=True
    with pytest.raises(ValidationError):
        CompareResponse.model_validate(data)
    assert json.loads((ROOT/"contracts/comparison.schema.json").read_text())==CompareResponse.model_json_schema()

def test_decode_and_rgb_determinism():
    image=decode_image(png())
    np.testing.assert_array_equal(synthetic_raw(image),synthetic_raw(decode_image(png())))
    assert not np.array_equal(synthetic_raw(image),synthetic_raw(decode_image(png("blue"))))
    transparent=Image.new("RGBA",(1,1),(255,0,0,0))
    out=BytesIO(); transparent.save(out,format="PNG")
    assert decode_image(out.getvalue()).getpixel((0,0))==(255,255,255)

@pytest.mark.parametrize("data", [b"", b"garbage", b"x"*(MAX_BYTES+1), png(size=(8193,1)), png()[:30]], ids=["empty", "invalid", "oversized", "wide", "truncated"])
def test_decode_rejects_unsafe(data):
    with pytest.raises(ValueError):
        decode_image(data)

def test_decode_rejects_animation_and_gif():
    out=BytesIO()
    Image.new("RGB",(2,2),"red").save(out, format="PNG", save_all=True, append_images=[Image.new("RGB",(2,2),"blue")])
    with pytest.raises(ValueError): decode_image(out.getvalue())
    out=BytesIO(); Image.new("RGB",(2,2)).save(out, format="GIF")
    with pytest.raises(ValueError): decode_image(out.getvalue())

def test_decode_pixel_limit_and_exif(monkeypatch):
    monkeypatch.setattr("backend.images.MAX_PIXELS", 63)
    with pytest.raises(ValueError): decode_image(png(size=(8,8)))
    monkeypatch.setattr("backend.images.MAX_PIXELS", 16_000_000)
    source=Image.new("RGB",(2,3),"red")
    exif=Image.Exif(); exif[274]=6
    out=BytesIO(); source.save(out,format="JPEG",exif=exif)
    assert decode_image(out.getvalue()).size==(3,2)

def test_actual_endpoints_and_cache():
    client=TestClient(create_app(mock_gpu=True,live_enabled=False))
    health=client.get("/health").json()
    assert health["mock_gpu"] is True and health["live_enabled"] is False
    response=client.post("/compare",files=files())
    assert response.status_code==200
    result=CompareResponse.model_validate(response.json())
    assert client.post("/compare",files=files()).json()==response.json()
    assert client.post("/compare",files=files(a=png(),b=png())).json()["difference"]["composite_deltas"]["focus"]==0
    body={"comparison_id":result.comparison_id,"question":"Which design is better?"}
    assert "No winner" in client.post("/chat",json=body).json()["answer"]
    assert "summary" in client.post("/explain",json=body).json()
    assert client.post("/explain",json={"comparison_id":"synthetic-portrait-v1"}).status_code==200
    assert client.post("/chat",json={"comparison_id":"missing"}).status_code==404
    assert client.post("/chat",json={"comparison_id":"x","question":"x"*2001}).status_code==422
    assert client.post("/compare",files=files(a=b"bad")).status_code==422
    assert client.post("/compare",files=files(a=b"x"*(MAX_BYTES+1))).status_code==422
    assert client.post("/compare").status_code==422
    assert client.post("/compare",files=files(),data={"mode":"unknown"}).status_code==422

@pytest.mark.parametrize("mock,enabled,consent", [(True,False,False),(True,True,True),(False,False,True),(False,True,False)])
def test_live_requires_all_gates(monkeypatch,mock,enabled,consent):
    def forbidden(*args):
        pytest.fail("must not invoke provider")
    monkeypatch.setitem(sys.modules,"backend.live",SimpleNamespace(predict_pair=forbidden))
    client=TestClient(create_app(mock_gpu=mock,live_enabled=enabled))
    assert client.post("/compare",files=files(),data={"mode":"live","consent":str(consent).lower()}).status_code==403
    assert client.post("/compare",files=files()).json()["provenance"]=="synthetic_demo"

def test_live_async_contract_and_failure(monkeypatch):
    calls=[]
    def fake(a,b):
        calls.append((a.mode,b.mode))

        return np.zeros(N_VERTICES),np.ones(N_VERTICES)
    monkeypatch.setitem(sys.modules,"backend.live",SimpleNamespace(predict_pair=fake))
    client=TestClient(create_app(mock_gpu=False,live_enabled=True))
    response=client.post("/compare",files=files(),data={"mode":"live","consent":"true"})
    assert response.status_code==200 and response.json()["provenance"]=="live_model"
    assert calls==[("RGB","RGB")]
    def broken(a,b): return [float("nan")],[1]
    monkeypatch.setitem(sys.modules,"backend.live",SimpleNamespace(predict_pair=broken))
    assert client.post("/compare",files=files(),data={"mode":"live","consent":"true"}).status_code==503
    assert client.post("/explain",json={"comparison_id":response.json()["comparison_id"]}).status_code==200

def test_cache_bound_expiry_and_copy(monkeypatch):
    cache=ComparisonCache(capacity=1,ttl=10)
    monkeypatch.setattr("backend.main.monotonic",lambda:0)
    one,two=preset("landing"),preset("portrait")
    cache.put(one)
    copy=cache.get(one.comparison_id); copy.design_a.vertex_activations[0]=99
    assert cache.get(one.comparison_id).design_a.vertex_activations[0]!=99
    cache.put(two)
    assert cache.get(one.comparison_id) is None
    monkeypatch.setattr("backend.main.monotonic",lambda:11)
    assert cache.get(two.comparison_id) is None

def test_environment_defaults(monkeypatch):
    monkeypatch.delenv("MOCK_GPU",raising=False)
    monkeypatch.delenv("LIVE_GPU_ENABLED",raising=False)
    health=TestClient(create_app()).get("/health").json()
    assert health["mock_gpu"] and not health["live_enabled"]

def test_live_timeout(monkeypatch):
    def fake(a,b):
        raise TimeoutError()
    monkeypatch.setitem(sys.modules,"backend.live",SimpleNamespace(predict_pair=fake))
    client=TestClient(create_app(mock_gpu=False,live_enabled=True))
    assert client.post("/compare",files=files(),data={"mode":"live","consent":"true"}).status_code==503

def test_live_concurrency(monkeypatch):
    import httpx
    async def scenario():
        from threading import Event
        entered,release=Event(),Event()
        def fake(a,b):
            entered.set()
            assert release.wait(timeout=5)
            return np.zeros(N_VERTICES),np.ones(N_VERTICES)
        monkeypatch.setitem(sys.modules,"backend.live",SimpleNamespace(predict_pair=fake))
        transport=httpx.ASGITransport(app=create_app(mock_gpu=False,live_enabled=True))
        async with httpx.AsyncClient(transport=transport,base_url="http://local") as client:
            first=asyncio.create_task(client.post("/compare",files=files(),data={"mode":"live","consent":"true"}))
            assert await asyncio.to_thread(entered.wait, 5)
            try:
                second=await client.post("/compare",files=files(),data={"mode":"live","consent":"true"})
                assert second.status_code==429
            finally:
                release.set()
                assert (await first).status_code==200
    asyncio.run(scenario())

