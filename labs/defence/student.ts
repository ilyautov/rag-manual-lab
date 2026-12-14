import type { Project } from './packet.ts';

// Замените заглушку. Состояние экрана передаётся между вызовами.
// Порядок поиска, основания, календарь и переходы описаны в README.md.
export const project: Project = (packet, previous) => {
  return { status: 'handoff', canSend: false, candidates: [], screen: null };
};
