import ky from "ky";
import { JobStatus } from "shared/backend/types";
import environment from "shared/environment";
import { delay } from "shared/tools";

export type Release = {
  sha: string;
  exclude_targets?: string[];
  // flag name -> values not supported by this release
  exclude_flags?: Record<string, string[]>;
};

type Tag = {
  flags: Record<string, TargetFlag>;
};

type TargetFlag = {
  values: string[];
};

type Target = {
  description: string;
  tags?: string[];
};

type CloudTargets = {
  releases: Record<string, Release>;
  flags: Record<string, TargetFlag>;
  tags: Record<string, Tag>;
  targets: Record<string, Target>;
};

type JobStatusParams = {
  release: string;
  target: string;
  flags: { name: string; value: string }[];
};

type Artifact = {
  created_at: string;
  updated_at: string;
  download_url: string;
};

type Job = {
  status: JobStatus;
  // Why the build failed: for programs, and as an English text for users
  error_type?: string;
  error?: string;
  build_attempts: number;
  artifacts?: [Artifact];
  build_started_at: string;
  build_ended_at: string;
  created_at: string;
  updated_at: string;
};

const systems: Partial<Record<NodeJS.Platform, string>> = {
  win32: "Windows",
  darwin: "macOS",
  linux: "Linux",
};

const userAgent = (): string =>
  `EdgeTX-Buddy/${process.env.BUDDY_VERSION ?? "dev"} (${
    systems[process.platform] ?? process.platform
  })`;

// Tells Cloudbuild that the request is from the desktop app. Browsers send their
// own user agent, and changing it there would need an extra CORS request.
const api = environment.isMain
  ? ky.create({ headers: { "User-Agent": userAgent() } })
  : ky;

export type BuildError = Error & { errorType?: string };

const buildError = ({ error, error_type: errorType }: Job): BuildError =>
  Object.assign(new Error(error ?? "Build failed"), { errorType });

export const fetchTargets = async (): Promise<CloudTargets> => {
  const response = await api("https://cloudbuild.edgetx.org/api/targets");
  const firmwares = await response.json();
  return firmwares as CloudTargets;
};

export const queryJobStatus = async (
  params: JobStatusParams,
  abortSignal: AbortSignal | undefined = undefined
): Promise<Job> => {
  const response = await api.post("https://cloudbuild.edgetx.org/api/status", {
    body: JSON.stringify(params),
    signal: abortSignal,
    throwHttpErrors: false,
  });

  const data = await response.json();
  if (!response.ok) {
    const { error } = data as { error?: string };
    throw new Error(error);
  }

  return data as Job;
};

export const createJob = async (params: JobStatusParams): Promise<Job> => {
  const response = await api.post("https://cloudbuild.edgetx.org/api/jobs", {
    body: JSON.stringify(params),
    throwHttpErrors: false,
  });

  const data = await response.json();
  if (!response.ok) {
    const { error } = data as { error?: string };
    throw new Error(error);
  }

  return data as Job;
};

export const waitForJobSuccess = async (
  params: JobStatusParams,
  updateStatus: (statusData: {
    jobStatus: JobStatus;
    startedAt: string;
  }) => void,
  timeoutMs = 960000 // 16mn
): Promise<Job | undefined> => {
  const iterTime = 5000;
  let timedOut = false;

  // job status data
  let startedAt = new Date().getTime().toString();
  let lastStatus: JobStatus | undefined;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
    timedOut = true;
  }, timeoutMs);

  /* eslint-disable no-await-in-loop */
  while (!timedOut) {
    try {
      const jobStatus = await queryJobStatus(params, controller.signal);

      // notify client of current status
      if (lastStatus !== jobStatus.status) {
        startedAt = new Date().getTime().toString();
        lastStatus = jobStatus.status;
      }
      updateStatus({ jobStatus: jobStatus.status, startedAt });

      if (jobStatus.status === "BUILD_ERROR") {
        clearTimeout(timeoutId);
        throw buildError(jobStatus);
      }

      if (jobStatus.status === "BUILD_SUCCESS") {
        clearTimeout(timeoutId);
        return jobStatus;
      }

      await delay(iterTime);
    } catch (err) {
      // ignore controller abort error, it's timeout
      if (err instanceof Error && err.name === "AbortError") {
        // Expected timeout abort
      } else {
        throw err;
      }
    }
  }
  /* eslint-enable no-await-in-loop */
  clearTimeout(timeoutId);
  throw new Error("Build process timeout");
};

export const downloadBinary = async (downloadUrl: string): Promise<Buffer> => {
  const response = await ky(downloadUrl, {
    headers: {
      origin: "null",
    },
  });
  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
};
