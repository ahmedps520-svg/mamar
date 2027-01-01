// Read only the selected audio track. In particular, a large HEVC camera
// video should never need to be decoded or copied into a JS ArrayBuffer.
import {
  BlobSource,
  BufferTarget,
  EncodedAudioPacketSource,
  EncodedPacketSink,
  Input,
  Output,
  MP4,
  QTFF,
  WEBM,
  MATROSKA,
  Mp4OutputFormat,
  WebMOutputFormat,
  WavOutputFormat,
} from "mediabunny";

const tooLong =
  "This is longer than 10 minutes. Choose a shorter song or video.";
export async function extractAudio(file, progress) {
  const input = new Input({
    source: new BlobSource(file),
    formats: [MP4, QTFF, WEBM, MATROSKA],
  });
  try {
    if (!(await input.canRead()))
      throw new Error("This video could not be read. Try an MP4 or MOV.");
    const track = await input.getPrimaryAudioTrack();
    if (!track)
      throw new Error("This video has no sound. Choose one with music.");
    const codec = await track.getCodec();
    const config = await track.getDecoderConfig();
    const format = [
      new Mp4OutputFormat(),
      new WebMOutputFormat(),
      new WavOutputFormat(),
    ].find((f) => f.getSupportedAudioCodecs().includes(codec));
    if (!config || !format)
      throw new Error("This sound could not be read. Try an MP4 or MOV.");
    const start = await track.getFirstTimestamp();
    const duration = (await track.computeDuration()) - start;
    if (
      !Number.isFinite(duration) ||
      duration > 600 ||
      config.numberOfChannels > 6
    )
      throw new Error(tooLong);
    const output = new Output({ format, target: new BufferTarget() });
    const audio = new EncodedAudioPacketSource(codec);
    output.addAudioTrack(audio);
    await output.start();
    let first = true,
      percent = 0;
    for await (const packet of new EncodedPacketSink(track).packets()) {
      const timestamp = Math.max(0, packet.timestamp - start);
      if (timestamp > 600) throw new Error(tooLong);
      await audio.add(
        packet.clone({ timestamp }),
        first ? { decoderConfig: config } : undefined,
      );
      first = false;
      const next = Math.floor((timestamp / duration) * 100);
      if (next >= percent + 3) {
        percent = next;
        progress(percent);
      }
    }
    if (first)
      throw new Error("This video has no sound. Choose one with music.");
    await output.finalize();
    return output.target.buffer;
  } finally {
    input.dispose();
  }
}
