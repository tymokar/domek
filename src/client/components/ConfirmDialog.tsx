import { TriangleAlert } from "lucide-react";
import {
  createContext,
  use,
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Button } from "./Button";

type ConfirmRequest = {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
};

const ConfirmContext = createContext<((request: ConfirmRequest) => void) | null>(null);

const supportsClosedBy = typeof HTMLDialogElement !== "undefined" && "closedBy" in HTMLDialogElement.prototype;

function isOutside(event: PointerEvent<HTMLDialogElement>) {
  const rect = event.currentTarget.getBoundingClientRect();
  return event.clientX < rect.left || event.clientX > rect.right
    || event.clientY < rect.top || event.clientY > rect.bottom;
}

export function useConfirm() {
  const confirm = use(ConfirmContext);
  if (!confirm) throw new Error("useConfirm musi być użyty wewnątrz ConfirmProvider.");
  return confirm;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const pressedOutside = useRef(false);
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!request) return;
    if (cancelButton.current) cancelButton.current.autofocus = true;
    if (!dialog.current?.open) dialog.current?.showModal();
  }, [request]);

  function handleClose() {
    const element = dialog.current;
    if (!element) return;
    const confirmed = element.returnValue === "confirm";
    element.returnValue = "";
    setRequest(null);
    if (confirmed) request?.onConfirm();
  }

  return (
    <ConfirmContext value={setRequest}>
      {children}
      <dialog
        ref={dialog}
        className="expense-modal confirm-dialog"
        closedby="any"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onClose={handleClose}
        onPointerDown={(event) => {
          pressedOutside.current = isOutside(event);
        }}
        onPointerUp={(event) => {
          if (!supportsClosedBy && pressedOutside.current && isOutside(event)) dialog.current?.close();
        }}
      >
        {request && (
          <form method="dialog" className="expense-modal-body">
            <div className="confirm-dialog-header">
              <span className="expense-modal-icon" aria-hidden="true">
                <TriangleAlert size={22} />
              </span>
              <h1 id={titleId} className="page-title min-w-0">{request.title}</h1>
            </div>
            <p id={descriptionId} className="confirm-dialog-description">{request.description}</p>
            <div className="expense-modal-actions">
              <Button ref={cancelButton} type="submit" variant="secondary" value="cancel">
                Anuluj
              </Button>
              <Button type="submit" variant="destructive" value="confirm">
                {request.confirmLabel}
              </Button>
            </div>
          </form>
        )}
      </dialog>
    </ConfirmContext>
  );
}
