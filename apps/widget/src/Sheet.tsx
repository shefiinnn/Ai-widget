import * as Dialog from "@radix-ui/react-dialog";
import type { ComponentProps } from "react";

export const Sheet = Dialog.Root;
export const SheetTitle = Dialog.Title;

export function SheetContent({
  side,
  children,
  ...props
}: ComponentProps<typeof Dialog.Content> & { side: "bottom" | "right" }) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="sheetOverlay" />
      <Dialog.Content {...props} data-side={side} className="sheetContent">
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  );
}
