"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { ImportDialog } from "@/components/transactions/import-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** Import and export of the whole ledger; the list page exports what is filtered. */
export function ExcelDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [importOpen, setImportOpen] = useState(false);

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nhập / xuất Excel</DialogTitle>
            <DialogDescription>Xuất ở đây gồm toàn bộ giao dịch của tất cả ví.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-2">
            <Button
              variant="outline"
              className="justify-start"
              onClick={() => {
                onOpenChange(false);
                setImportOpen(true);
              }}
            >
              <Upload className="text-primary" />
              Nhập từ Excel
            </Button>
            <Button variant="outline" className="justify-start" asChild>
              <a href="/api/export/transactions?period=all&format=xlsx">
                <Download className="text-primary" />
                Xuất Excel
              </a>
            </Button>
            <Button variant="outline" className="justify-start" asChild>
              <a href="/api/export/transactions?period=all&format=csv">
                <Download className="text-primary" />
                Xuất CSV
              </a>
            </Button>
            <Button variant="outline" className="justify-start" asChild>
              <a href="/api/export/template">
                <FileSpreadsheet className="text-primary" />
                Tải file mẫu
              </a>
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onDone={() => void queryClient.invalidateQueries()}
      />
    </>
  );
}
