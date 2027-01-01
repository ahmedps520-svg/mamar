// Turns a song or video into something to dance to. The browser can only decode
// sound on the main thread. Reading the sound out of a video and finding the
// beats run in a worker, which has no access to the camera or the network.
const sound = /\.(mp3|m4a|aac|wav|aiff?|flac|ogg|opus)$/i;
export const tooLong =
  "This is longer than 10 minutes. Choose a shorter song or video.";

export async function importSong(file, update, signal) {
  const worker = new Worker(new URL("./import-worker.js", import.meta.url), {
    type: "module",
  });
  const stopped = new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(new Error("Cancelled.")), {
      once: true,
    });
    worker.onerror = () =>
      reject(new Error("This file could not be read. Try an MP4, MOV or MP3."));
  });
  stopped.catch(() => {});
  const ask = (message, transfer = []) =>
    Promise.race([
      stopped,
      new Promise((resolve, reject) => {
        worker.onmessage = ({ data }) => {
          if (data.progress !== undefined)
            update(`Reading the sound, ${data.progress}%`);
          else if (data.error)
            reject(
              new Error(
                data.error.length < 120
                  ? data.error
                  : "This video could not be read. Try an MP4 or MOV.",
              ),
            );
          else resolve(data);
        };
        worker.postMessage(message, transfer);
      }),
    ]);
  try {
    update("Reading the sound");
    const audio =
      file.type.startsWith("audio/") || sound.test(file.name)
        ? await file.arrayBuffer()
        : (await ask({ file })).audio;
    const kept = audio.slice(0);
    let buffer;
    try {
      // Resample to keep the decoded track small on phones.
      const context = new OfflineAudioContext(1, 1, 32000);
      buffer = await context.decodeAudioData(audio);
    } catch {
      throw new Error(
        "This sound could not be played. Try an MP4, MOV or MP3.",
      );
    }
    if (buffer.duration > 600) throw new Error(tooLong);
    update("Finding the beat");
    const samples = buffer.getChannelData(0).slice();
    if (buffer.numberOfChannels > 1) {
      const right = buffer.getChannelData(1);
      for (let i = 0; i < samples.length; i++)
        samples[i] = (samples[i] + right[i]) * 0.5;
    }
    const { analysis } = await ask({ samples, rate: buffer.sampleRate }, [
      samples.buffer,
    ]);
    return {
      name: file.name.replace(/\.[^.]+$/, ""),
      length: buffer.duration,
      analysis,
      sound: kept,
    };
  } finally {
    worker.terminate();
  }
}
