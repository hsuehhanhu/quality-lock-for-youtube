import { createStorage } from "../shared/storage";
import { createBridge } from "./bridge-core";

createBridge({ win: window, storage: createStorage() });
