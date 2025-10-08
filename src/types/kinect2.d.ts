declare module "kinect2" {
  export default class Kinect2 {
    open(): boolean;
    close(): void;
    openMultiSourceReader(options: { frameTypes: number }): void;
    closeMultiSourceReader(): void;
    on(event: string, callback: (frame: any) => void): void;
    // Common FrameType constants (optional subset)
    static FrameType: {
      color: number;
      body: number;
      depth: number;
      infrared: number;
      bodyIndex: number;
    };
  }
}
