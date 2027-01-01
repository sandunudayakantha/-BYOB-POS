import { apiClient } from "@/app/core/http/api-client";

export interface DeletePrepDefinitionMutationInput {
  prepId: number;
}

export async function deletePrepDefinitionMutation(
  input: DeletePrepDefinitionMutationInput
): Promise<void> {
  await apiClient.delete(`/inventory/preps/definitions/${input.prepId}`);
}
