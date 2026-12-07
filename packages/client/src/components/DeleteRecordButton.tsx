import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { apiDelete } from "@/api/client";
import { useConfirm } from "@/components/ConfirmDialog";

export function DeleteRecordButton({ url, queryKey, name, message }: {
  url: string; queryKey: string; name: string; message: string;
}) {
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => apiDelete(url),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [queryKey] });
      toast.success(`${name} deleted`);
    },
    onError: (error: any) => toast.error(error.response?.data?.error?.message || `Failed to delete ${name}`),
  });
  return <button type="button" aria-label={`Delete ${name}`} title={`Delete ${name}`}
    className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
    disabled={mutation.isPending}
    onClick={async () => {
      if (await confirm({ title: `Delete ${name}?`, message, confirmLabel: "Delete", variant: "danger" })) mutation.mutate();
    }}><Trash2 className="h-4 w-4" /></button>;
}
