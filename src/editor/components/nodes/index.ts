import { TriggerNode }   from "./TriggerNode";
import { NavigateNode }  from "./NavigateNode";
import { ExtractNode }   from "./ExtractNode";
import { ConditionNode } from "./ConditionNode";
import { LoopNode }      from "./LoopNode";
import { MergeNode }     from "./MergeNode";
import { CustomJsNode }  from "./CustomJsNode";
import { OutputNode }    from "./OutputNode";

export { TriggerNode, NavigateNode, ExtractNode, ConditionNode, LoopNode, MergeNode, CustomJsNode, OutputNode };

export const nodeTypes = {
  trigger:    TriggerNode,
  navigate:   NavigateNode,
  extract:    ExtractNode,
  condition:  ConditionNode,
  loop:       LoopNode,
  merge:      MergeNode,
  "custom-js": CustomJsNode,
  output:     OutputNode,
};
