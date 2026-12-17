import type { z } from "zod";
import type {
  CalculatorFormSchema,
  QualityRequirementSchema,
  TaskTypeSchema,
  WorkloadListSchema,
  WorkloadSchema,
} from "@/lib/validation/workload";

export type TaskType = z.infer<typeof TaskTypeSchema>;
export type QualityRequirement = z.infer<typeof QualityRequirementSchema>;
export type Workload = z.infer<typeof WorkloadSchema>;
export type WorkloadList = z.infer<typeof WorkloadListSchema>;
export type CalculatorFormValues = z.infer<typeof CalculatorFormSchema>;
