/** Read-only Feature 13 contracts. UI integration is deferred to Phase 13.3. */
export interface EstimationAccuracy {
  eligibleTaskCount: number;
  eligibleWeekCount: number;
  estimatedMinutes: number;
  actualMinutes: number;
  sufficientData: boolean;
  factor: number | null;
  deviationPercent: number | null;
}
export interface WorkloadForecast {
  weekId: string;
  period: 'historical' | 'ongoing' | 'future';
  capacityMinutes: number;
  estimatedMinutes: number;
  actualMinutes: number;
  missingEstimateCount: number;
  forecastMinutes: number | null;
  remainingForecastMinutes: number | null;
  remainingCapacityMinutes: number;
  suggestedEstimatedBudgetMinutes: number | null;
  estimatedReductionMinutes: number | null;
  unavailableReason: 'historical' | 'insufficient-history' | 'missing-estimates' | null;
  warnings: ('ESTIMATED_OVER_CAPACITY' | 'FORECAST_OVER_CAPACITY')[];
}
export interface WorkloadProjection {
  asOf: string;
  timezone: string;
  currentWeekId: string;
  estimation: EstimationAccuracy;
  plans: WorkloadForecast[];
}
export interface WorkloadAnalytics extends Omit<WorkloadProjection, 'plans'> {
  estimatedPlanningBudgetMinutes: number | null;
  from: string;
  to: string;
  trends: {
    weekId: string;
    estimatedMinutes: number;
    actualMinutes: number;
    eligibleTaskCount: number;
    pairedEstimatedMinutes: number;
    pairedActualMinutes: number;
  }[];
  plan: WorkloadForecast;
}
