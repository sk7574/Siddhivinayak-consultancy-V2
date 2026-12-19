export interface ScrollTargetElement {
  scrollTop: number;
}

export interface ScrollEnvironment {
  scrollTo: (options: {top: number; left: number; behavior: ScrollBehavior}) => void;
  documentElement?: ScrollTargetElement | null;
  body?: ScrollTargetElement | null;
}

export function scrollElementAndWindowToTop(
  container: ScrollTargetElement | null | undefined,
  env?: ScrollEnvironment
): void {
  if (container) {
    container.scrollTop = 0;
  }

  const targetEnv: ScrollEnvironment | null =
    env ??
    (typeof window !== 'undefined'
      ? {
          scrollTo: (opts) => window.scrollTo(opts),
          documentElement: typeof document !== 'undefined' ? document.documentElement : null,
          body: typeof document !== 'undefined' ? document.body : null,
        }
      : null);

  if (!targetEnv) return;

  if (targetEnv.documentElement) {
    targetEnv.documentElement.scrollTop = 0;
  }
  if (targetEnv.body) {
    targetEnv.body.scrollTop = 0;
  }
  targetEnv.scrollTo({top: 0, left: 0, behavior: 'auto'});
}
