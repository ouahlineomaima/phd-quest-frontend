import type { ResearchLevel } from '../../core/services/research-api';
import type { IslandStyle } from './island-style-picker';
export interface RoadmapYear {
  islandStyle?: IslandStyle;
  id: string;
  title: string;
  order: number;
}
export interface RoadmapStructure {
  defenseTargetDate?: string | null;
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
    | 'set-defense-target'
    | 'reorder-years'
    | 'reorder-levels'
    | 'move-level'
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
    | 'save-evidence'
    | 'complete-level';
  yearId?: string;
  targetDate?: string | null;
  islandStyle?: IslandStyle;
  yearIds?: string[];
  levelIds?: string[];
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
