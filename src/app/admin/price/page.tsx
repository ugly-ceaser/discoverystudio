import type { Metadata } from "next";
import { Panel } from "@/components/ui/panel";
import { DataList } from "@/components/ui/data-list";
import { actionColumns, naira } from "@/features/admin/parts";
import { PriceForm } from "@/features/admin/price-form";
import { listPriceChanges } from "@/features/admin/queries";
import { dollars } from "@/lib/money";
import { requireAdmin } from "@/server/auth";
import { getPrice, getUsdCents } from "@/server/pay/price";

export const metadata: Metadata = { title: "Price" };

export default async function AdminPricePage() {
  await requireAdmin();
  const [now, price, changes] = await Promise.all([getUsdCents(), getPrice(), listPriceChanges()]);
  return (
    <>
      <h1 className="mb-8 text-3xl">Price</h1>
      <div className="grid gap-12">
        <Panel
          title="What clients pay now"
          description="For the PDF of each approved Product Blueprint."
        >
          {now === null ? (
            <p>We couldn’t load the price. Reload the page in a moment.</p>
          ) : (
            <>
              <p className="text-pine text-4xl font-bold">{dollars(now)}</p>
              <p className="text-muted mt-1">
                {price
                  ? `${naira(price.amount)} at today’s rate. The naira amount follows the dollar.`
                  : "There is no dollar rate to trust right now, so nobody can pay."}
              </p>
            </>
          )}
        </Panel>
        {now === null ? null : (
          <Panel title="Change it">
            <PriceForm now={now} />
          </Panel>
        )}
        <Panel title="Earlier changes" description="The newest 25. All of them are in the log.">
          <DataList
            caption="Earlier changes"
            rows={changes}
            rowKey={({ id }) => id}
            columns={actionColumns}
            empty={<p className="text-muted">The price hasn’t been changed yet.</p>}
          />
        </Panel>
      </div>
    </>
  );
}
