import { concatMp4, mp4Compat, mp4Info } from "../src/index.mjs";

// File objects come from the two pickers in join.html, in playback order.
export async function joinClips(files) {
  const names = files.map(file => file.name);
  const clips = await Promise.all(files.map(async file =>
    new Uint8Array(await file.arrayBuffer())
  ));
  const match = mp4Compat(clips, { names });
  if (!match.ok) throw new Error(match.reason);

  const bytes = concatMp4(clips);
  const { duration, tracks } = mp4Info(bytes);
  const video = tracks.find(track => track.kind === "video");
  if (!video) throw new Error("Choose two clips with a video track for this example.");

  return {
    file: new Blob([bytes], { type: "video/mp4" }),
    frames: video.sampleCount,
    seconds: duration,
  };
}
