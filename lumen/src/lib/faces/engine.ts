import path from "path";
import sharp from "sharp";

/**
 * Self-hosted face detection + recognition.
 *
 * Engine: @vladmandic/face-api (MIT) on @tensorflow/tfjs-node (Apache-2.0).
 * Detector: SSD MobileNet v1. Recognition: the dlib ResNet face model, which
 * turns each face into 128 numbers. Two faces belong to the same person when
 * the Euclidean distance between their numbers is small (see FACE_THRESHOLD).
 *
 * Everything is loaded lazily on first use, so the rest of the app never pays
 * for TensorFlow, and a server that can't load it simply reports face search
 * as unavailable instead of crashing.
 */

export type DetectedFace = {
  descriptor: number[];
  // Box as fractions of the analysed image.
  x: number;
  y: number;
  w: number;
  h: number;
  score: number;
};

/** Long edge the image is resized to before detection. */
const ANALYSE_SIZE = 1600;

/* Minimal shape of the parts of face-api / tfjs we use. */
type Tensor3D = { dispose(): void };
type FaceApi = {
  nets: Record<"ssdMobilenetv1" | "faceLandmark68Net" | "faceRecognitionNet", { loadFromDisk(dir: string): Promise<void> }>;
  SsdMobilenetv1Options: new (o: { minConfidence: number; maxResults?: number }) => unknown;
  detectAllFaces(
    input: Tensor3D,
    options: unknown,
  ): {
    withFaceLandmarks(): {
      withFaceDescriptors(): Promise<
        { detection: { score: number; box: { x: number; y: number; width: number; height: number } }; descriptor: Float32Array }[]
      >;
    };
  };
};
type Tf = { tensor3d(data: Uint8Array, shape: [number, number, number], dtype: "int32"): Tensor3D };

type Engine = { faceapi: FaceApi; tf: Tf };

const g = globalThis as unknown as { lumenFaceEngine?: Promise<Engine | null>; lumenFaceError?: string };

async function load(): Promise<Engine | null> {
  try {
    process.env.TF_CPP_MIN_LOG_LEVEL ??= "2";
    // Node's own require, untouched by webpack: these are native packages and
    // webpack would otherwise rewrite require.resolve to a module id.
    const nodeRequire = eval("require") as NodeRequire;
    const tf = nodeRequire("@tensorflow/tfjs-node") as Tf;
    const faceapi = nodeRequire("@vladmandic/face-api") as FaceApi;
    const modelDir = process.env.FACE_MODEL_DIR || path.join(path.dirname(nodeRequire.resolve("@vladmandic/face-api/package.json")), "model");
    await faceapi.nets.ssdMobilenetv1.loadFromDisk(modelDir);
    await faceapi.nets.faceLandmark68Net.loadFromDisk(modelDir);
    await faceapi.nets.faceRecognitionNet.loadFromDisk(modelDir);
    return { faceapi, tf };
  } catch (e) {
    g.lumenFaceError = (e as Error).message;
    console.error("[faces] engine unavailable:", g.lumenFaceError);
    return null;
  }
}

export function faceEngine(): Promise<Engine | null> {
  if (!g.lumenFaceEngine) g.lumenFaceEngine = load();
  return g.lumenFaceEngine;
}

export async function faceEngineAvailable(): Promise<boolean> {
  return (await faceEngine()) !== null;
}

/** Detect every face in an image (any format sharp reads) and describe it. */
export async function detectFaces(input: Buffer, opts: { minConfidence?: number } = {}): Promise<DetectedFace[]> {
  const engine = await faceEngine();
  if (!engine) throw new Error("Face search is not available on this server.");
  const { data, info } = await sharp(input, { failOn: "error" })
    .rotate()
    .resize(ANALYSE_SIZE, ANALYSE_SIZE, { fit: "inside", withoutEnlargement: true })
    .removeAlpha()
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });

  const tensor = engine.tf.tensor3d(new Uint8Array(data.buffer, data.byteOffset, data.length), [info.height, info.width, 3], "int32");
  try {
    const results = await engine.faceapi
      .detectAllFaces(tensor, new engine.faceapi.SsdMobilenetv1Options({ minConfidence: opts.minConfidence ?? 0.5, maxResults: 200 }))
      .withFaceLandmarks()
      .withFaceDescriptors();
    return results.map((r) => ({
      descriptor: Array.from(r.descriptor),
      x: r.detection.box.x / info.width,
      y: r.detection.box.y / info.height,
      w: r.detection.box.width / info.width,
      h: r.detection.box.height / info.height,
      score: r.detection.score,
    }));
  } finally {
    tensor.dispose();
  }
}

/**
 * Max distance for "same person". 0.5 is stricter than face-api's usual 0.6:
 * in testing, every pair between 0.5 and 0.6 was two different people, and a
 * guest seeing strangers' photos is worse than missing a borderline match.
 */
export function faceThreshold(): number {
  const v = Number(process.env.FACE_MATCH_THRESHOLD);
  return Number.isFinite(v) && v > 0.2 && v < 0.8 ? v : 0.5;
}

export function faceDistance(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i]! - b[i]!;
    sum += d * d;
  }
  return Math.sqrt(sum);
}
