import { extractAudio } from "./video-audio.js";
import { analyze } from "./beats.js";

self.onmessage = async ({ data }) => {
  try {
    if (data.file) {
      const audio = await extractAudio(data.file, (progress) =>
        self.postMessage({ progress }),
      );
      self.postMessage({ audio }, [audio]);
    } else {
      self.postMessage({ analysis: analyze(data.samples, data.rate) });
    }
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
