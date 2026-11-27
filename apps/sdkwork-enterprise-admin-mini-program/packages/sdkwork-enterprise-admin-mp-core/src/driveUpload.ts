export type DriveUploadPhase =
  | "prepared"
  | "uploading"
  | "part_uploaded"
  | "completing"
  | "completed";

export interface DriveUploadAttribution {
  readonly appResourceType: string;
  readonly appResourceId: string;
  readonly scene: string;
  readonly source: string;
}

export interface DriveUploadInput {
  readonly file: {
    readonly name: string;
    readonly size: number;
    readonly type?: string;
    readonly readRange?: (offsetBytes: number, lengthBytes: number) => Promise<ArrayBuffer>;
  };
  readonly originalFileName?: string;
}

export interface DriveUploadResult {
  readonly nodeId: string | null;
  readonly uploadItemId: string;
  readonly uploadSessionId: string;
}

export interface DriveUploadPort {
  uploadAttachment(input: DriveUploadInput): Promise<DriveUploadResult>;
}
