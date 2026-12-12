# mp4cat

Join compatible MP4 clips in a browser or Node. mp4cat copies compressed
video and audio samples onto one timeline, keeping the original picture and
sound without re-encoding. Check the tracks first. Two files with the same
extension can have incompatible settings.

## Try a before-and-after edit

Use the saved clips from Nanoodle’s [Add snow to a clip](https://nanoodle.com/guide/examples/add-snow-to-a-clip#result). You can follow this example without an account, a model call or FFmpeg.

1. Save [plain.mp4](https://nanoodle.com/examples/gallery/add-snow-to-a-clip/plain.mp4) and [snow.mp4](https://nanoodle.com/examples/gallery/add-snow-to-a-clip/snow.mp4) in a new folder.
2. Choose the [command line](#command-line), [Node](#node) or [browser](#browser).
3. Play the joined file. About five seconds in, the dock and boat turn white and the quiet rumble starts again. Snow is already on the dock in the edited shot.

| Clip | Picture | Sound | Video frames |
| --- | --- | --- | ---: |
| plain.mp4 | 832 × 480, H.264, 24 fps | AAC stereo, 32 kHz | 124 |
| snow.mp4 | 832 × 480, H.264, 24 fps | AAC stereo, 32 kHz | 125 |
| Joined | 832 × 480, H.264, 24 fps | AAC stereo, 32 kHz | 249 |

The video track lasts 10.375 seconds. The audio extends a little further, so the file reports about 10.43 seconds. Keep the first frame of the second clip for this comparison.

## Command line

Use Node 22.23.5+, 24.22.3+ or 26.13.1+. In the folder with the two files, install the package, inspect the tracks, join the clips in order and check the result.

```bash
npm install mp4cat
npx mp4cat --info plain.mp4 snow.mp4
npx mp4cat plain.mp4 snow.mp4 -o joined.mp4
npx mp4cat --info joined.mp4
```

Look for **249 samples** on the video line. `--info` describes each file. Joining also checks the codec configuration, which can differ even if the resolution and frame rate match.

### What if my clips differ?

For example, Nanoodle’s [two-camera train edit](https://nanoodle.com/guide/local-edits#join-two-shots) uses one shot at 848 × 480 and another at 864 × 480. Their audio rates also differ. The editor can convert the shots for you. mp4cat will report the first difference and stop. Pick compatible clips or convert both to the same settings before trying again.

### Other CLI options

- Add `--json` to `--info` for machine-readable output.
- Use `-o -` to write the MP4 to standard output. Redirect it to a file or pipe it to another program.
- `--dedup` drops the first video sample of each later clip. It does **no comparison** and leaves the audio intact. Dropping a keyframe can break playback. See [the API notes](#api) before using it.

Use a new output name if you want to keep an existing file. File output is staged next to the target and renamed after writing succeeds. A write failure preserves an existing file. Permissions and resolved symlink targets are preserved. For concurrent successful writes, the last rename wins. An interrupted process can leave a `.mp4cat-*` directory next to the output. Standard output is a stream and cannot be rolled back.

## Node

Run `npm install mp4cat` as above. Save this as `join.mjs` next to the clips, then run `node join.mjs`. It creates `comparison.mp4` and refuses to overwrite a previous copy.

```js
import { readFile, writeFile } from "node:fs/promises";
import { concatMp4, mp4Compat, mp4Info } from "mp4cat";

const names = ["plain.mp4", "snow.mp4"];
const clips = await Promise.all(names.map(name => readFile(name)));
const match = mp4Compat(clips, { names });
if (!match.ok) throw new Error(match.reason);

const result = concatMp4(clips);
await writeFile("comparison.mp4", result, { flag: "wx" });
console.log(mp4Info(result));
```

The Node package includes TypeScript declarations and has no runtime dependencies. Call `mp4Compat` before `concatMp4` in your own code too.

## Browser

The [example page](https://github.com/nanoodlecom/mp4cat/blob/main/examples/join.html) uses the [browser module](https://github.com/nanoodlecom/mp4cat/blob/main/examples/join.mjs) from the source checkout. Run these commands in a separate directory with Git and Python 3 installed.

```bash
git clone https://github.com/nanoodlecom/mp4cat
cd mp4cat
python3 -m http.server 8080 --bind 127.0.0.1
```

1. Open [the local example](http://127.0.0.1:8080/examples/join.html). Use that address so the browser can import the JavaScript modules.
2. Choose `plain.mp4` as **First clip** and `snow.mp4` as **Second clip**.
3. Choose **Join clips**, play the result and select **Save joined.mp4**.
4. Try a different second clip. The old download disappears as soon as you change a file. If the clips differ, the page tells you which setting to check.

The file pickers supply the bytes directly to the browser. The server only serves the example code. Press Ctrl+C in the terminal to stop it.

## API

Full TypeScript declarations ship with the package.

- **`isMp4(u8)`** → `boolean` — quick sniff: does this `Uint8Array` start with
  an mp4 `ftyp` box?
- **`mp4Compat(bufs, opts?)`** → `{ ok, reason }` — strict compatibility gate
  over an array of mp4 byte buffers. `ok: true` only when every clip has the
  same track shape (video and audio each all-or-none, at most one of each),
  the same resolution, **byte-identical video codec config**
  (`avcC`/`hvcC`/`vpcC`/`av1C` — SPS/PPS for H.264), and matching audio codec,
  sample rate, and channels. Otherwise `reason` is one sentence naming the
  first offending clip and what differs; pass `opts.names` (e.g. filenames) to
  label clips in it. A false positive would silently corrupt output, so any
  doubt (including parse errors) fails the gate.
- **`mp4ParamsMatch(bufs)`** → `boolean` — `mp4Compat(bufs).ok`, kept for
  back-compat.
- **`concatMp4(buffers, opts?)`** → `Uint8Array` — concatenate whole-file mp4
  buffers into one **streamable** mp4: `moov` written before `mdat`
  (faststart) and samples interleaved across tracks in ~0.5 s chunks, so the
  result plays progressively over HTTP without seeking to the far end of the
  file. `opts.dedup: true` drops each later clip's **first video sample** —
  useful when clips are chained continuations where clip N+1's first frame
  duplicates clip N's last frame. Caution: on most files that first sample is
  a keyframe — if it's the clip's *only* keyframe, dropping it makes the rest
  of that clip undecodable, and audio is not correspondingly trimmed (≈ one
  frame of A/V drift per seam). `dedup` is only safe for clips authored with
  that chaining in mind; default is `false`. Call `mp4Compat` first —
  `concatMp4` does not re-check.
- **`mp4Info(u8)`** → `{ fragmented, duration, tracks }` — friendly probe:
  per-track codec (4cc + friendly name), duration, sample count, video
  width/height/fps, audio channels/sample rate. No ffprobe needed.
- **`parseMp4(u8)`** → `{ tracks, fragmented }` — the underlying parser
  (track kind, timescale, sample table, dimensions), exported for
  inspection/debugging. Reads classic `moov` sample tables **and**
  `moof`/`traf`/`trun` fragments.

## Tests

`npm test` generates its mp4 fixtures at test time with `ffmpeg`/`ffprobe`; if
they're not on your PATH, the fixture-based tests skip cleanly with a message
(the library itself never needs ffmpeg). The suite includes full-decode checks
on concatenated output, fragmented and audio-only fixtures, and CLI
end-to-end runs. It also runs the commands and Node code above with
small local clips and compares their output to the browser module.
The tests do not download the lake videos.

## Limitations

- **mp4 in, mp4 out.** No webm, mov, or mkv. H.264+AAC is the tested path;
  the match gate also recognizes `hvcC`/`vpcC`/`av1C` video and
  `dOps`/`alac` audio configs and will pass matching clips through unchanged.
- **Inputs must already match.** Same codec config bytes, same resolution,
  same audio codec/rate/channels. mp4cat **errors rather than silently
  re-encoding** — the error tells you which clip differs and how; re-encode to
  matching parameters first
  (e.g. `ffmpeg -i in.mp4 -c:v libx264 -pix_fmt yuv420p -c:a aac out.mp4`).
- **Whole files in memory.** Buffers in, buffer out — fine for clips, not
  designed for multi-gigabyte movies. Outputs past 4 GiB are refused
  (32-bit chunk offsets) rather than corrupted.
- **At most one video and one audio track.** Extra tracks (subtitles,
  chapters, second audio) are not carried through; `mp4Compat` rejects such
  files. Audio-only (m4a) works; video-only works.
- **Edit lists are not preserved.** Clips relying on `elst` for A/V sync or
  leading-sample trims may drift slightly at seams.
- **Malformed or unsupported timelines fail closed.** Sample tables must agree,
  samples must point inside `mdat` payloads, and timescales/sample durations
  must be positive. Each track supports one sample description. Fragment decode
  timestamps must be contiguous within a file; gaps, overlaps, and unknown
  track IDs are rejected. An initial fragment decode origin is normalized per
  track; differing initial A/V origins are not preserved.
- **Output timing has bounds.** Rescaling that rounds a sample duration to zero,
  overflows a sample field, or needs incompatible signed/unsigned composition
  offsets is rejected. Movie duration is limited to 32-bit milliseconds
  (about 49.7 days); track media durations can use 64-bit fields.
- **Timescale mismatches are rescaled with rounding.** Clips whose tracks use
  a different timescale than the first clip get their sample durations
  rescaled to the first clip's timescale via `Math.round`, so a tiny drift is
  possible at seams; byte-identical codec config is still required.

The [state-machine audit](https://github.com/nanoodlecom/mp4cat/blob/main/docs/state-machines.md) records parser, timeline,
output, CLI, and release transitions and their regression coverage.

## Provenance

mp4cat grew out of the **Combine** step in the [Nanoodle editor](https://nanoodle.com) ([source](https://github.com/nanoodlecom/nanoodle)). It handles the case where both pictures and sound can be copied directly. See [five local edits](https://nanoodle.com/guide/local-edits) for examples involving conversion, audio mixing and frame selection.

## Publishing to npm

Configure npm Trusted Publishing for `mp4cat` with GitHub repository
`nanoodlecom/mp4cat`, workflow `test.yml`, environment `npm`, and direct
publish enabled. The GitHub environment accepts `main` only.

A version change on `main` runs the tests and publishes the resulting
archive. To release an already-declared version, run the `test` workflow
from `main` and enter that exact package version.

## License

[MIT](LICENSE)
