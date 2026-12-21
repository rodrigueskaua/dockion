export type Translator = (message: string, ...args: Array<string | number>) => string;

const fill = (message: string, args: Array<string | number>): string => message.replace(/\{(\d+)\}/g, (_, index) => String(args[Number(index)] ?? ''));

let translator: Translator = (message, ...args) => fill(message, args);

// The English text is the key. This module does not import vscode, so the render code
// stays reusable. The extension plugs vscode.l10n.t in here when it activates.
export const setTranslator = (next?: Translator): void => {
  translator = next ?? ((message, ...args) => fill(message, args));
};

export const t = (message: string, ...args: Array<string | number>): string => translator(message, ...args);
