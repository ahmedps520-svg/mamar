// Ask for a camera without requiring the browser to expose its orientation.
// Some iOS web views support capture but cannot satisfy exact facingMode.
const denied = new Set([
  "NotAllowedError",
  "PermissionDeniedError",
  "SecurityError",
]);
const rearLabel =
  /\b(back|rear|environment|arrière|trasera|rückkamera)\b|خلف|背面|后置/i;
const frontLabel = /\b(front|facetime|selfie|avant|frontal)\b|أمام|前面|前置/i;
export const looksFront = (track) => {
  const facing = track.getSettings?.().facingMode;
  return facing ? facing === "user" : frontLabel.test(track.label);
};
export const stopStream = (stream) =>
  stream?.getTracks().forEach((track) => track.stop());

export function cameraIssue(reason, stage = "capture") {
  const name = reason?.name;
  if (stage === "preview")
    return {
      title: "Preview paused",
      message:
        "The camera opened. Tap Start preview to play the live video inline.",
      preview: true,
    };
  if (name === "NoCaptureAPI" || name === "EmbeddedCameraBlocked")
    return {
      title: "Open in Safari",
      message:
        "This window doesn’t offer camera access. Copy the link, paste it into Safari, then tap Enable camera and choose Allow.",
    };
  if (denied.has(name))
    return {
      title: "Camera access blocked",
      message:
        "In Safari, open the page menu beside the address, then Website Settings. Set Camera to Allow and try again. If you’re inside another app, open this link in Safari first.",
    };
  if (
    name === "NotFoundError" ||
    name === "OverconstrainedError" ||
    name === "NoRearCamera"
  )
    return {
      title: "No rear camera found",
      message:
        "Open the game directly in Safari on your phone. Check that Camera is allowed for this site, then try again.",
    };
  if (
    name === "NotReadableError" ||
    name === "AbortError" ||
    name === "TrackStartError"
  )
    return {
      title: "Camera didn’t start",
      message:
        "Close other apps or tabs using the camera, then try again. If it still won’t start, reopen the link in Safari.",
    };
  if (name === "NoFrames")
    return {
      title: "No video received",
      message:
        "Close other camera apps and try again. If the preview stays blank, open the link in Safari.",
    };
  return {
    title: "Camera interrupted",
    message:
      "Try again in Safari. If it still fails, share the error shown below.",
  };
}

async function cameras(media) {
  try {
    return (await media.enumerateDevices()).filter(
      (d) => d.kind === "videoinput" && d.deviceId,
    );
  } catch {
    return [];
  }
}

export async function openCamera(media, active, front = false) {
  if (!media?.getUserMedia)
    throw new DOMException("Camera API missing", "NoCaptureAPI");
  const request = (video) => media.getUserMedia({ video, audio: false });
  let stream;
  try {
    // The 4:3 modes see the widest strip of floor in front of the player. More
    // frames a second make each landing easier to time.
    stream = await request({
      facingMode: { ideal: front ? "user" : "environment" },
      width: { ideal: 1024 },
      height: { ideal: 768 },
      frameRate: { ideal: 60 },
    });
  } catch (error) {
    // Never prompt again after a denial. Only relax device constraints.
    if (
      ![
        "OverconstrainedError",
        "NotFoundError",
        "ConstraintNotSatisfiedError",
        "TypeError",
      ].includes(error.name) ||
      !active()
    )
      throw error;
    const inputs = await cameras(media);
    if (!active()) return null;
    const label = front ? frontLabel : rearLabel;
    const wanted = inputs.find((d) => label.test(d.label));
    stream = await request(
      wanted ? { deviceId: { exact: wanted.deviceId } } : true,
    );
  }
  if (!active()) {
    stopStream(stream);
    return null;
  }
  const track = stream.getVideoTracks()[0];
  if (!track) {
    stopStream(stream);
    throw new DOMException("No video track", "NotFoundError");
  }
  if (front || !looksFront(track)) return stream;

  // Device labels may only be exposed after permission is granted. Release the
  // first stream before opening another one, as WebKit can mute concurrent feeds.
  const inputs = await cameras(media);
  const id = track.getSettings?.().deviceId;
  stopStream(stream);
  const alternatives = inputs.filter(
    (d) => d.deviceId !== id && !frontLabel.test(d.label),
  );
  const rear =
    alternatives.find((d) => rearLabel.test(d.label)) || alternatives[0];
  if (!active()) return null;
  if (rear) {
    const other = await request({ deviceId: { exact: rear.deviceId } });
    if (!active()) {
      stopStream(other);
      return null;
    }
    const replacement = other.getVideoTracks()[0];
    if (replacement && !looksFront(replacement)) return other;
    stopStream(other);
  }
  throw new DOMException("Only the front camera was exposed", "NoRearCamera");
}

// Check the selected lens, since torch support can differ across rear cameras.
export function supportsTorch(track) {
  if (!track?.applyConstraints) return false;
  try {
    const torch = track.getCapabilities?.().torch;
    if (Array.isArray(torch)) return torch.includes(true);
    return torch ?? typeof track.getSettings?.().torch === "boolean";
  } catch {
    return false;
  }
}

export async function setTorch(track, enabled) {
  if (!supportsTorch(track))
    throw new DOMException("No flashlight", "NotSupportedError");
  await track.applyConstraints({ advanced: [{ torch: enabled }] });
  // Advanced constraints may be skipped without rejecting the promise.
  if (
    track.getSettings?.().torch === !enabled &&
    track.readyState !== "ended"
  ) {
    await track.applyConstraints({ torch: { exact: enabled } });
    if (track.getSettings?.().torch === !enabled)
      throw new DOMException("Flashlight did not change", "OperationError");
  }
}
