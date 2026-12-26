export interface EventSession {
  id: string;
  eventId: string;
  title: string;
  description: string;
  startTime: string | null;
  endTime: string | null;
  location: string | null;
  createdAt: Date;
  updatedAt: Date;
}
