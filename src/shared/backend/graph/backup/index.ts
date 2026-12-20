import { mergeSchemas } from "@graphql-tools/schema";
import local from "./local";
import folderSync from "./folderSync";

export default {
  schema: mergeSchemas({
    schemas: [local.schema, folderSync.schema],
  }),
};
