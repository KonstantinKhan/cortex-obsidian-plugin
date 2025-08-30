// models/Task.ts
export interface Task {
  id: string;
  title: string;
  description?: string;
  status: 'todo' | 'in_progress' | 'done' | 'blocked';
  priority: number; // 1-10
  createdAt: Date;
  updatedAt: Date;
  dueDate?: Date;
  tags: string[];
  metadata?: Record<string, any>; // для будущих расширений
}

export interface TaskEdge {
  id: string;
  fromTaskId: string;
  toTaskId: string;
  type: 'depends_on' | 'blocks' | 'subtask_of' | 'related_to';
  createdAt: Date;
  metadata?: Record<string, any>;
}

export interface TaskGraph {
  tasks: Map<string, Task>;
  edges: Map<string, TaskEdge>;
  version: number; // для оптимистичных обновлений
  lastModified: Date;
}

// models/GraphTypes.ts
export interface GraphTraversalOptions {
  maxDepth?: number;
  edgeTypes?: string[];
  includeCompleted?: boolean;
}

export interface DependencyChain {
  path: Task[];
  edges: TaskEdge[];
  depth: number;
}

// services/interfaces/TaskGraphAPI.ts
export interface TaskGraphAPI {
  // CRUD операции
  createTask(task: Omit<Task, 'id' | 'createdAt' | 'updatedAt'>): Promise<Task>;
  updateTask(id: string, updates: Partial<Task>): Promise<Task>;
  deleteTask(id: string): Promise<void>;
  getTask(id: string): Promise<Task | null>;
  getAllTasks(): Promise<Task[]>;
  
  // Управление связями
  addEdge(edge: Omit<TaskEdge, 'id' | 'createdAt'>): Promise<TaskEdge>;
  removeEdge(id: string): Promise<void>;
  getTaskEdges(taskId: string): Promise<TaskEdge[]>;
  
  // Графовые операции
  findDependencies(taskId: string, options?: GraphTraversalOptions): Promise<DependencyChain[]>;
  findDependents(taskId: string, options?: GraphTraversalOptions): Promise<Task[]>;
  findLeaves(edgeType?: string): Promise<Task[]>;
  findRoots(edgeType?: string): Promise<Task[]>;
  detectCycles(): Promise<string[][]>;
  
  // Поиск и фильтрация
  searchTasks(query: string): Promise<Task[]>;
  filterTasks(predicate: (task: Task) => boolean): Promise<Task[]>;
  
  // Персистенс
  save(): Promise<void>;
  load(): Promise<void>;
  
  // События для реактивности
  onTaskChanged: (callback: (task: Task) => void) => void;
  onEdgeChanged: (callback: (edge: TaskEdge) => void) => void;
}

// services/storage/StorageAdapter.ts
export interface StorageAdapter {
  read(): Promise<string | null>;
  write(data: string): Promise<void>;
  exists(): Promise<boolean>;
}

// services/storage/FileStorageAdapter.ts
import { App } from 'obsidian';

export class FileStorageAdapter implements StorageAdapter {
  constructor(
    private app: App,
    private filePath: string = 'task-graph-data.json'
  ) {}

  async read(): Promise<string | null> {
    try {
      const file = this.app.vault.getAbstractFileByPath(this.filePath);
      if (!file) return null;
      
      const content = await this.app.vault.read(file as any);
      return content;
    } catch (error) {
      console.warn('Failed to read task graph data:', error);
      return null;
    }
  }

  async write(data: string): Promise<void> {
    try {
      await this.app.vault.adapter.write(this.filePath, data);
    } catch (error) {
      console.error('Failed to write task graph data:', error);
      throw error;
    }
  }

  async exists(): Promise<boolean> {
    const file = this.app.vault.getAbstractFileByPath(this.filePath);
    return file !== null;
  }
}

// services/TaskGraphService.ts
import { TaskGraphAPI, Task, TaskEdge, TaskGraph, DependencyChain, GraphTraversalOptions } from '../models';
import { StorageAdapter } from './storage/StorageAdapter';

export class TaskGraphService implements TaskGraphAPI {
  private graph: TaskGraph;
  private taskChangeCallbacks: ((task: Task) => void)[] = [];
  private edgeChangeCallbacks: ((edge: TaskEdge) => void)[] = [];
  private autoSaveTimeout: NodeJS.Timeout | null = null;

  constructor(
    private storageAdapter: StorageAdapter,
    private autoSaveDelay: number = 2000 // автосохранение через 2 сек после изменений
  ) {
    this.graph = {
      tasks: new Map(),
      edges: new Map(),
      version: 1,
      lastModified: new Date()
    };
  }

  // CRUD операции
  async createTask(taskData: Omit<Task, 'id' | 'createdAt' | 'updatedAt'>): Promise<Task> {
    const task: Task = {
      ...taskData,
      id: this.generateId(),
      createdAt: new Date(),
      updatedAt: new Date()
    };

    this.graph.tasks.set(task.id, task);
    this.markModified();
    this.notifyTaskChanged(task);
    this.scheduleAutoSave();
    
    return task;
  }

  async updateTask(id: string, updates: Partial<Task>): Promise<Task> {
    const existingTask = this.graph.tasks.get(id);
    if (!existingTask) {
      throw new Error(`Task with id ${id} not found`);
    }

    const updatedTask: Task = {
      ...existingTask,
      ...updates,
      id, // защита от изменения id
      updatedAt: new Date()
    };

    this.graph.tasks.set(id, updatedTask);
    this.markModified();
    this.notifyTaskChanged(updatedTask);
    this.scheduleAutoSave();
    
    return updatedTask;
  }

  async deleteTask(id: string): Promise<void> {
    if (!this.graph.tasks.has(id)) {
      throw new Error(`Task with id ${id} not found`);
    }

    // Удаляем все связанные edges
    const edgesToDelete = Array.from(this.graph.edges.values())
      .filter(edge => edge.fromTaskId === id || edge.toTaskId === id);
    
    for (const edge of edgesToDelete) {
      this.graph.edges.delete(edge.id);
    }

    this.graph.tasks.delete(id);
    this.markModified();
    this.scheduleAutoSave();
  }

  async getTask(id: string): Promise<Task | null> {
    return this.graph.tasks.get(id) || null;
  }

  async getAllTasks(): Promise<Task[]> {
    return Array.from(this.graph.tasks.values());
  }

  // Управление связями
  async addEdge(edgeData: Omit<TaskEdge, 'id' | 'createdAt'>): Promise<TaskEdge> {
    // Проверяем существование задач
    if (!this.graph.tasks.has(edgeData.fromTaskId) || !this.graph.tasks.has(edgeData.toTaskId)) {
      throw new Error('One or both tasks do not exist');
    }

    // Проверяем на создание циклов (для depends_on и blocks)
    if (['depends_on', 'blocks'].includes(edgeData.type)) {
      const wouldCreateCycle = await this.wouldCreateCycle(edgeData.fromTaskId, edgeData.toTaskId);
      if (wouldCreateCycle) {
        throw new Error('Adding this edge would create a cycle');
      }
    }

    const edge: TaskEdge = {
      ...edgeData,
      id: this.generateId(),
      createdAt: new Date()
    };

    this.graph.edges.set(edge.id, edge);
    this.markModified();
    this.notifyEdgeChanged(edge);
    this.scheduleAutoSave();
    
    return edge;
  }

  async removeEdge(id: string): Promise<void> {
    if (!this.graph.edges.has(id)) {
      throw new Error(`Edge with id ${id} not found`);
    }

    this.graph.edges.delete(id);
    this.markModified();
    this.scheduleAutoSave();
  }

  async getTaskEdges(taskId: string): Promise<TaskEdge[]> {
    return Array.from(this.graph.edges.values())
      .filter(edge => edge.fromTaskId === taskId || edge.toTaskId === taskId);
  }

  // Графовые операции
  async findDependencies(taskId: string, options: GraphTraversalOptions = {}): Promise<DependencyChain[]> {
    const { maxDepth = 10, edgeTypes = ['depends_on', 'subtask_of'], includeCompleted = false } = options;
    const visited = new Set<string>();
    const chains: DependencyChain[] = [];

    const traverse = (currentTaskId: string, path: Task[], edges: TaskEdge[], depth: number) => {
      if (depth >= maxDepth || visited.has(currentTaskId)) {
        return;
      }

      visited.add(currentTaskId);
      const currentTask = this.graph.tasks.get(currentTaskId);
      if (!currentTask) return;

      if (!includeCompleted && currentTask.status === 'done') {
        return;
      }

      const currentPath = [...path, currentTask];

      // Находим исходящие edges нужных типов
      const outgoingEdges = Array.from(this.graph.edges.values())
        .filter(edge => 
          edge.fromTaskId === currentTaskId && 
          edgeTypes.includes(edge.type)
        );

      if (outgoingEdges.length === 0 && path.length > 0) {
        // Это лист - добавляем цепочку
        chains.push({
          path: currentPath,
          edges: [...edges],
          depth
        });
      } else {
        // Продолжаем обход
        for (const edge of outgoingEdges) {
          traverse(edge.toTaskId, currentPath, [...edges, edge], depth + 1);
        }
      }
    };

    traverse(taskId, [], [], 0);
    return chains;
  }

  async findLeaves(edgeType: string = 'depends_on'): Promise<Task[]> {
    const tasksWithOutgoingEdges = new Set(
      Array.from(this.graph.edges.values())
        .filter(edge => edge.type === edgeType)
        .map(edge => edge.fromTaskId)
    );

    return Array.from(this.graph.tasks.values())
      .filter(task => !tasksWithOutgoingEdges.has(task.id));
  }

  async findRoots(edgeType: string = 'depends_on'): Promise<Task[]> {
    const tasksWithIncomingEdges = new Set(
      Array.from(this.graph.edges.values())
        .filter(edge => edge.type === edgeType)
        .map(edge => edge.toTaskId)
    );

    return Array.from(this.graph.tasks.values())
      .filter(task => !tasksWithIncomingEdges.has(task.id));
  }

  async detectCycles(): Promise<string[][]> {
    const cycles: string[][] = [];
    const visited = new Set<string>();
    const inPath = new Set<string>();

    const dfs = (taskId: string, path: string[]) => {
      if (inPath.has(taskId)) {
        // Найден цикл
        const cycleStart = path.indexOf(taskId);
        cycles.push(path.slice(cycleStart).concat(taskId));
        return;
      }

      if (visited.has(taskId)) {
        return;
      }

      visited.add(taskId);
      inPath.add(taskId);

      // Следуем по depends_on и blocks edges
      const outgoingEdges = Array.from(this.graph.edges.values())
        .filter(edge => 
          edge.fromTaskId === taskId && 
          ['depends_on', 'blocks'].includes(edge.type)
        );

      for (const edge of outgoingEdges) {
        dfs(edge.toTaskId, [...path, taskId]);
      }

      inPath.delete(taskId);
    };

    for (const taskId of this.graph.tasks.keys()) {
      if (!visited.has(taskId)) {
        dfs(taskId, []);
      }
    }

    return cycles;
  }

  // Поиск и фильтрация
  async searchTasks(query: string): Promise<Task[]> {
    const lowerQuery = query.toLowerCase();
    return Array.from(this.graph.tasks.values())
      .filter(task => 
        task.title.toLowerCase().includes(lowerQuery) ||
        task.description?.toLowerCase().includes(lowerQuery) ||
        task.tags.some(tag => tag.toLowerCase().includes(lowerQuery))
      );
  }

  async filterTasks(predicate: (task: Task) => boolean): Promise<Task[]> {
    return Array.from(this.graph.tasks.values()).filter(predicate);
  }

  // Персистенс
  async save(): Promise<void> {
    try {
      const serializable = {
        tasks: Object.fromEntries(this.graph.tasks),
        edges: Object.fromEntries(this.graph.edges),
        version: this.graph.version,
        lastModified: this.graph.lastModified.toISOString()
      };

      const data = JSON.stringify(serializable, null, 2);
      await this.storageAdapter.write(data);
    } catch (error) {
      console.error('Failed to save task graph:', error);
      throw error;
    }
  }

  async load(): Promise<void> {
    try {
      const data = await this.storageAdapter.read();
      if (!data) return;

      const parsed = JSON.parse(data);
      
      this.graph = {
        tasks: new Map(Object.entries(parsed.tasks || {})),
        edges: new Map(Object.entries(parsed.edges || {})),
        version: parsed.version || 1,
        lastModified: new Date(parsed.lastModified || Date.now())
      };
    } catch (error) {
      console.error('Failed to load task graph:', error);
      // Не бросаем ошибку - продолжаем с пустым графом
    }
  }

  // События
  onTaskChanged(callback: (task: Task) => void): void {
    this.taskChangeCallbacks.push(callback);
  }

  onEdgeChanged(callback: (edge: TaskEdge) => void): void {
    this.edgeChangeCallbacks.push(callback);
  }

  // Приватные методы
  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  private markModified(): void {
    this.graph.version++;
    this.graph.lastModified = new Date();
  }

  private scheduleAutoSave(): void {
    if (this.autoSaveTimeout) {
      clearTimeout(this.autoSaveTimeout);
    }
    
    this.autoSaveTimeout = setTimeout(() => {
      this.save().catch(error => {
        console.error('Auto-save failed:', error);
      });
    }, this.autoSaveDelay);
  }

  private async wouldCreateCycle(fromTaskId: string, toTaskId: string): Promise<boolean> {
    // Простая проверка: можем ли мы добраться от toTask до fromTask
    const visited = new Set<string>();
    
    const canReach = (currentId: string, targetId: string): boolean => {
      if (currentId === targetId) return true;
      if (visited.has(currentId)) return false;
      
      visited.add(currentId);
      
      const outgoingEdges = Array.from(this.graph.edges.values())
        .filter(edge => 
          edge.fromTaskId === currentId && 
          ['depends_on', 'blocks'].includes(edge.type)
        );
      
      return outgoingEdges.some(edge => canReach(edge.toTaskId, targetId));
    };
    
    return canReach(toTaskId, fromTaskId);
  }

  private notifyTaskChanged(task: Task): void {
    this.taskChangeCallbacks.forEach(callback => {
      try {
        callback(task);
      } catch (error) {
        console.error('Error in task change callback:', error);
      }
    });
  }

  private notifyEdgeChanged(edge: TaskEdge): void {
    this.edgeChangeCallbacks.forEach(callback => {
      try {
        callback(edge);
      } catch (error) {
        console.error('Error in edge change callback:', error);
      }
    });
  }
}