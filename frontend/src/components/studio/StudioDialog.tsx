"use client";

import { useEffect, useRef, type ComponentProps } from "react";

type Props = Pick<ComponentProps<"dialog">, "aria-label" | "aria-labelledby" | "children"> & {
  onDismiss: () => void;
};

export function StudioDialog({ onDismiss, children, ...label }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      {...label}
      ref={ref}
      className="studio-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onDismiss();
      }}
    >
      {children}
    </dialog>
  );
}
