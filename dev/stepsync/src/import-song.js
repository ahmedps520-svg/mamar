// Browser audio decoding lives on the main thread. Demuxing and beat
// detection run in a removable worker with no camera or network access.
export function importSong(file, update, signal) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./import-worker.js", import.meta.url), {
      type: "module",
    });
    let buffer;
    const close = () => {
      signal.removeEventListener("abort", abort);
      worker.terminate();
    };
    const fail = (message) => {
      close();
      reject(new Error(message));
    };
    const abort = () => fail("Import cancelled.");
    signal.addEventListener("abort", abort, { once: true });
    worker.onerror = () =>
      fail("Couldn’t read the video. Try another MP4 or MOV.");
    worker.onmessage = async ({ data }) => {
      if (data.error) {
        fail(
          data.error.length < 120
            ? data.error
            : "Can’t read this video. Try a different MP4 or MOV.",
        );
      } else if (data.audio) {
        update("Finding the beat…");
        try {
          // Resample to keep the decoded track small on mobile devices.
          const context = new OfflineAudioContext(1, 1, 32000);
          buffer = await context.decodeAudioData(data.audio);
          if (signal.aborted) return;
          const samples = buffer.getChannelData(0).slice();
          if (buffer.numberOfChannels > 1) {
            const right = buffer.getChannelData(1);
            for (let i = 0; i < samples.length; i++)
              samples[i] = (samples[i] + right[i]) * 0.5;
          }
          worker.postMessage({ samples, rate: buffer.sampleRate }, [
            samples.buffer,
          ]);
        } catch {
          fail("Can’t decode this audio. Try an MP4 or MOV with AAC sound.");
        }
      } else if (data.analysis) {
        close();
        resolve({ name: file.name, buffer, analysis: data.analysis });
      } else update("Reading audio · " + data.progress + "%");
    };
    worker.postMessage({ file });
  });
}
