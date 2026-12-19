import "server-only";
import { renderToBuffer } from "@react-pdf/renderer";
import { DeliveryNotePdf } from "@/components/print/delivery-note-pdf";
import { InvoicePdf } from "@/components/print/invoice-pdf";
import type { DeliveryNotePrint, InvoicePrint } from "@/lib/queries/print";
import { formatDate } from "@/lib/utils";

const printedAt = () => formatDate(new Date(), "datetime");

export const renderInvoicePdf = (data: InvoicePrint) =>
  renderToBuffer(<InvoicePdf data={data} printedAt={printedAt()} />);

export const renderDeliveryNotePdf = (data: DeliveryNotePrint) =>
  renderToBuffer(<DeliveryNotePdf data={data} printedAt={printedAt()} />);
