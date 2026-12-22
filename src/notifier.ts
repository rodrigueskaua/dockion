import * as vscode from 'vscode';
import { recentLogs } from './docker';
import { DockerEvent, ProblemTracker } from './events';
import { problemText } from './problems';

export const createNotifier = (showLogs: (id: string) => Promise<void>): ((event: DockerEvent) => Promise<void>) => {
  const tracker = new ProblemTracker();
  return async (event) => {
    const problem = tracker.feed(event);
    const settings = vscode.workspace.getConfiguration('dockion');
    if (!problem || !settings.get<boolean>('notifyOnProblems', true)) return;
    if (!problem.name) problem.name = problem.id.slice(0, 12);
    const tail = await recentLogs(problem.id, 5);
    const logs = vscode.l10n.t('Show logs');
    const off = vscode.l10n.t('Turn off');
    const choice = await vscode.window.showWarningMessage(problemText(problem, tail), logs, off);
    if (choice === logs) await showLogs(problem.id);
    else if (choice === off) await settings.update('notifyOnProblems', false, vscode.ConfigurationTarget.Global);
  };
};
