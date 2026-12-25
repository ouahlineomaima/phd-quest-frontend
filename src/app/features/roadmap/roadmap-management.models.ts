import type { ResearchLevel } from '../../core/services/research-api';
export interface RoadmapYear {
  id: string;
  title: string;
  order: number;
}
export interface RoadmapStructure {
  modelVersion: 1 | 2;
  revision: number;
  years: RoadmapYear[];
  levels: ResearchLevel[];
  migrationRequired: boolean;
  canManage: boolean;
  limits: { years: number; levels: number; checkpoints: number; goals: number };
}
export interface RoadmapCommand {
  type:
    | 'setup'
    | 'add-year'
    | 'rename-year'
    | 'delete-year'
    | 'add-level'
    | 'edit-level'
    | 'delete-level'
    | 'add-checkpoint'
    | 'edit-checkpoint'
    | 'edit-checkpoints'
    | 'revalidate-level'
    | 'delete-checkpoint'
    | 'link-goals'
    | 'validate-checkpoint'
    | 'complete-level';
  yearId?: string;
  levelId?: string;
  checkpointIdentity?: string;
  title?: string;
  description?: string;
  mandatory?: boolean;
  goalIds?: string[];
  completed?: boolean;
  evidence?: string;
  activate?: boolean;
  confirm?: boolean;
  objectives?: string[];
  checkpoints?: {
    checkpointIdentity?: string;
    title: string;
    description: string;
    mandatory: boolean;
  }[];
  deleteCheckpointIds?: string[];
}
