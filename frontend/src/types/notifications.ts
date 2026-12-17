export interface ScanNotification {
  id: string;
  predictedClass: string;
  confidence: number;
  inferencePath: "fast" | "verification" | "uncertain";
  createdAt: string;
  source: string;
  read: boolean;
}
