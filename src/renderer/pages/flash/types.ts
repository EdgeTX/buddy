import React from "react";

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export type StepComponent<P = {}> = React.FC<
  {
    onNext?: () => void;
    onPrevious?: () => void;
    onRestart?: () => void;
  } & P
>;
