import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cameraIssue,
  openCamera,
  supportsTorch,
  setTorch,
} from "../src/capture.js";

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
  const selected = await openCamera(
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
  const selected = await openCamera(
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
    openCamera(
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
    await openCamera({ getUserMedia: async () => back }, () => false),
    null,
  );
  assert.ok(back.getTracks()[0].stopped);
});

test("torch control is specific to the active camera and checks ignored constraints", async () => {
  const track = {
    getCapabilities: () => ({ torch: [true, false] }),
    getSettings: () => ({ torch: lit }),
    async applyConstraints(opts) {
      if (opts.torch) lit = opts.torch.exact;
    },
  };
  let lit = false;
  assert.equal(supportsTorch(track), true);
  await setTorch(track, true);
  assert.equal(lit, true);
  await setTorch(track, false);
  assert.equal(lit, false);
  track.applyConstraints = async () => {};
  await assert.rejects(setTorch(track, true), { name: "OperationError" });
  track.getCapabilities = () => ({ torch: false });
  assert.equal(supportsTorch(track), false);
  await assert.rejects(setTorch(track, true), { name: "NotSupportedError" });
  assert.equal(supportsTorch({}), false);
});

test("the front camera is only used when asked for", async () => {
  const front = stream("user", "front");
  const media = {
    async getUserMedia({ video }) {
      assert.equal(video.facingMode.ideal, "user");
      return front;
    },
  };
  assert.equal(await openCamera(media, () => true, true), front);
  assert.equal(front.getVideoTracks()[0].stopped, false);
});
