import { test } from "node:test";
import assert from "node:assert/strict";
import { cameraIssue, openRearCamera } from "../src/capture.js";

function stream(facingMode, deviceId) {
  const track = {
    stopped: false,
    stop() {
      this.stopped = true;
    },
    getSettings: () => ({ facingMode, deviceId }),
  };
  return { getVideoTracks: () => [track], getTracks: () => [track] };
}

test("capture relaxes unsupported constraints and requests video only", async () => {
  let calls = 0;
  const actual = stream("environment", "back");
  const selected = await openRearCamera(
    {
      async getUserMedia({ audio, video }) {
        assert.equal(audio, false);
        if (!calls++) {
          assert.equal(video.facingMode.ideal, "environment");
          throw new DOMException("unsupported", "OverconstrainedError");
        }
        assert.equal(video, true);
        return actual;
      },
    },
    () => true,
  );
  assert.equal(selected, actual);
  assert.equal(calls, 2);
});
test("if the browser gives a selfie camera, release it before switching to the rear", async () => {
  const front = stream("user", "front"),
    back = stream("environment", "back");
  const selected = await openRearCamera(
    {
      async getUserMedia({ video }) {
        if (!video.deviceId) return front;
        assert.equal(video.deviceId.exact, "back");
        assert.ok(front.getTracks()[0].stopped);
        return back;
      },
      async enumerateDevices() {
        return [{ kind: "videoinput", label: "Back Camera", deviceId: "back" }];
      },
    },
    () => true,
  );
  assert.equal(selected, back);
});
test("denial never retries automatically, blocked playback has its own recovery", async () => {
  let calls = 0;
  const denied = new DOMException("denied", "NotAllowedError");
  await assert.rejects(
    openRearCamera(
      {
        async getUserMedia() {
          calls++;
          throw denied;
        },
      },
      () => true,
    ),
    denied,
  );
  assert.equal(calls, 1);
  assert.equal(cameraIssue(denied).title, "Camera access blocked");
  assert.equal(cameraIssue(denied, "preview").preview, true);
});
test("leaving during the permission prompt stops the stream on arrival", async () => {
  const back = stream("environment", "back");
  assert.equal(
    await openRearCamera({ getUserMedia: async () => back }, () => false),
    null,
  );
  assert.ok(back.getTracks()[0].stopped);
});
