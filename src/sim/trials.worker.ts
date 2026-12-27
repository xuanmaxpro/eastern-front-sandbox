import { trial, type Experiment, type Config, type Job } from './session';

let source: Experiment, config: Config;
self.onmessage = ({data}: MessageEvent<{source:Experiment; config:Config} | Job>) => {
  if ('source' in data) {
    source=data.source;
    config=data.config;
  } else {
    self.postMessage(trial(source,config,data));
  }
};
