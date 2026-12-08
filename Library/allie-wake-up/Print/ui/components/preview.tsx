import type { Ref } from "preact";

// The paper: a frame that is both the preview and what gets printed.
export function Preview({
  frameRef,
  srcdoc,
  onLoad,
}: {
  frameRef: Ref<HTMLIFrameElement>;
  srcdoc: string;
  onLoad: () => void;
}) {
  return (
    <div class="print-stage">
      <iframe
        class="print-frame"
        title="Print preview"
        ref={frameRef}
        srcdoc={srcdoc}
        onLoad={onLoad}
      />
    </div>
  );
}
