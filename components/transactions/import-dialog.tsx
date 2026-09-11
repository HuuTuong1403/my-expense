"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}

interface ProgressEvent {
  percent?: number;
  written?: number;
  total?: number;
  errors?: string[];
  error?: string;
  done?: boolean;
}

export function ImportDialog({ open, onOpenChange, onDone }: ImportDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<ProgressEvent | null>(null);
  const [pending, setPending] = useState(false);

  async function startImport() {
    if (!file) {
      toast.error("Chọn file Excel trước");
      return;
    }
    setPending(true);
    setProgress({ percent: 0, written: 0, total: 0 });
    const formData = new FormData();
    formData.append("file", file);
    const response = await fetch("/api/import/transactions", { method: "POST", body: formData });
    if (!response.body) {
      setPending(false);
      toast.error("Không nhận được tiến trình import");
      return;
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      const chunks = buffer.split("\n\n");
      buffer = chunks.pop() ?? "";
      for (const chunk of chunks) {
        const line = chunk.replace(/^data:\s*/, "");
        if (!line) {
          continue;
        }
        const payload = JSON.parse(line) as ProgressEvent;
        setProgress(payload);
        if (payload.error) {
          toast.error(payload.error);
        }
        if (payload.done) {
          toast.success(`Đã ghi ${payload.written}/${payload.total} dòng`);
          onDone();
        }
      }
    }
    setPending(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Import Excel</DialogTitle>
        </DialogHeader>
        <Input
          type="file"
          accept=".xlsx,.xls"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
        {progress ? (
          <div className="space-y-2">
            <Progress value={progress.percent ?? 0} />
            <p className="text-sm text-muted-foreground">
              {progress.percent ?? 0}% · Đã ghi {progress.written ?? 0}/{progress.total ?? 0} dòng
            </p>
            {progress.errors?.length ? (
              <p className="text-xs text-destructive">{progress.errors.slice(0, 5).join(" · ")}</p>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Tối đa 5000 dòng. Dùng template để nhập đúng cột.</p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
          <Button onClick={startImport} disabled={pending}>
            {pending ? "Đang import..." : "Bắt đầu"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
