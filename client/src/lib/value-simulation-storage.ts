import { replayValueSimulation, type ValueSimulation } from "@shared/valueSimulation";

export const VALUE_SIMULATION_UPDATED_EVENT = "value-simulation-updated";
export const valueSimulationStorageKey = (configId: string) => `value-simulation:v1:${configId}`;

export function loadValueSimulation(configId: string): ValueSimulation | null {
  const raw = localStorage.getItem(valueSimulationStorageKey(configId));
  if (!raw) return null;
  const saved = JSON.parse(raw) as ValueSimulation;
  if (saved.configId !== configId || saved.schemaVersion !== 1 ||
    !Array.isArray(saved.projects) || !Array.isArray(saved.commands) || saved.commands.length > 500) {
    throw new Error("The saved scenario does not match this company. Reset to start again.");
  }
  return replayValueSimulation(saved);
}

export function saveValueSimulation(run: ValueSimulation) {
  localStorage.setItem(valueSimulationStorageKey(run.configId), JSON.stringify(run));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new window.CustomEvent(VALUE_SIMULATION_UPDATED_EVENT, { detail: { configId: run.configId } }));
  }
}

export function clearValueSimulation(configId: string) {
  localStorage.removeItem(valueSimulationStorageKey(configId));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new window.CustomEvent(VALUE_SIMULATION_UPDATED_EVENT, { detail: { configId } }));
  }
}
