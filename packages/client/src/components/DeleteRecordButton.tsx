import { localizedError, tr, useModuleLocale } from "@/lib/module-translations";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { apiDelete } from "@/api/client";
import { useConfirm } from "@/components/ConfirmDialog";

export function DeleteRecordButton({ url, queryKey, name, message }: {
  url: string; queryKey: string; name: string; message: string;
}) {
  useModuleLocale();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => apiDelete(url),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [queryKey] });
      toast.success(tr("{{value0}} deleted", {value0: name}));
    },
    onError: (error: any) => toast.error(localizedError(error.response?.data?.error?.message, tr("Failed to delete {{value0}}", {value0: name}))),
  });
  return <button type="button" aria-label={tr("Delete {{value0}}", {value0: name})} title={tr("Delete {{value0}}", {value0: name})}
    className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
    disabled={mutation.isPending}
    onClick={async () => {
      if (await confirm({ title: `Delete ${name}?`, message, confirmLabel: tr("Delete"), variant: "danger" })) mutation.mutate();
    }}><Trash2 className="h-4 w-4" /></button>;
}
