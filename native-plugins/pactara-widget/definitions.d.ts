export type WidgetRunningWorkout = {
  /** ms since epoch */
  startedAt: number;
  title: string;
  exerciseIndex: number;
  exerciseCount: number;
  exerciseName: string | null;
};
export interface WidgetPlugin {
  /** true only in builds that ship the widget extension (iOS 17+ for the widget itself). */
  isSupported(): Promise<{ supported: boolean }>;
  getToken(): Promise<{ token: string | null }>;
  setToken(options: { token: string; apiBase: string }): Promise<void>;
  clearToken(): Promise<void>;
  setRunningWorkout(options: WidgetRunningWorkout): Promise<void>;
  clearRunningWorkout(): Promise<void>;
  reloadAll(): Promise<void>;
}
