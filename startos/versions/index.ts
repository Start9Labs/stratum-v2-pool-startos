import { VersionGraph } from '@start9labs/start-sdk'
import { current } from './current'
import { v_0_9_2_2 } from './v0.9.2_2'
import { v_0_9_2_3 } from './v0.9.2_3'

export const versionGraph = VersionGraph.of({
  current,
  other: [v_0_9_2_2, v_0_9_2_3],
})
