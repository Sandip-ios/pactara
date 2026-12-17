/**
 * Front-camera check-in clips are saved the way the preview shows them: mirrored, like a mirror.
 * The camera frame is drawn flipped onto the canvas that is recorded, so the file itself is
 * mirrored for everyone (review, post, poster, feed). Anything drawn afterwards (the filter word)
 * goes on top of the saved picture and is never flipped. The back camera is never mirrored.
 */
export type CameraFacing = "user" | "environment";

/** Only the front camera is mirrored. */
export const mirrorsRecording = (facing: CameraFacing): boolean => facing === "user";

/** Whether the recording has to go through a canvas: a front-camera clip, or a colour look. */
export const needsCanvasRecording = (facing: CameraFacing, css: string): boolean =>
  mirrorsRecording(facing) || (!!css && css !== "none");

type FrameContext = Pick<CanvasRenderingContext2D, "save" | "restore" | "translate" | "scale" | "drawImage">;

/** Draws one camera frame onto the recorded canvas, flipped left to right when `mirror` is set. The flip never outlives the call. */
export function drawCameraFrame(g: FrameContext, source: CanvasImageSource, w: number, h: number, mirror: boolean) {
  if (!mirror) {
    g.drawImage(source, 0, 0, w, h);
    return;
  }
  g.save();
  try {
    g.translate(w, 0);
    g.scale(-1, 1);
    g.drawImage(source, 0, 0, w, h);
  } finally {
    g.restore();
  }
}
