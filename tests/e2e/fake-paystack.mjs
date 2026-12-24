// Stands in for Paystack and for the source of dollar rates in the browser tests.
import { createServer } from "node:http";

const [, , port, app] = process.argv;
const payments = new Map();
const json = (response, status, body) => {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
};

createServer(async (request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${port}`);
  const reference = url.pathname.split("/").at(-1);
  const payment = payments.get(reference);
  if (url.pathname === "/") return response.end("ready");
  if (url.pathname === "/rates")
    return json(response, 200, { result: "success", rates: { NGN: 1398.91711 } });
  if (url.pathname === "/transaction/initialize") {
    let body = "";
    for await (const chunk of request) body += chunk;
    const input = JSON.parse(body);
    payments.set(input.reference, { ...input, status: "abandoned" });
    return json(response, 200, {
      data: { authorization_url: `http://127.0.0.1:${port}/checkout/${input.reference}` },
    });
  }
  if (url.pathname.startsWith("/transaction/verify/")) {
    if (!payment) return json(response, 400, { code: "transaction_not_found" });
    return json(response, 200, {
      data: {
        id: 1,
        reference,
        status: payment.status,
        amount: payment.paid ?? payment.amount,
        currency: "NGN",
        domain: "test",
        paid_at: payment.status === "success" ? new Date().toISOString() : null,
      },
    });
  }
  // The browser also asks for an icon.
  if (!payment) return json(response, 404, {});
  // How the bank reacts, for the tests.
  if (url.pathname.startsWith("/bank/")) {
    payment.status = url.searchParams.get("status");
    return json(response, 200, {});
  }
  if (url.pathname.startsWith("/about/")) return json(response, 200, payment);
  // What a client does on Paystack's page. "quiet" pays without returning.
  const here = (address) => app + new URL(address).pathname + new URL(address).search;
  if (url.pathname.startsWith("/pay/")) {
    payment.status = "success";
    if (url.searchParams.has("amount")) payment.paid = Number(url.searchParams.get("amount"));
    if (url.searchParams.has("quiet")) return response.end("paid");
  }
  if (url.pathname.startsWith("/pay/") || url.pathname.startsWith("/return/")) {
    const back = `${here(payment.callback_url)}&trxref=${reference}&reference=${reference}`;
    response.writeHead(302, { location: back });
    return response.end();
  }
  response.setHeader("content-type", "text/html");
  response.end(`<h1>Pay ${payment.currency} ${payment.amount / 100}</h1>
    <p>${payment.email}</p>
    <a href="/pay/${reference}">Pay now</a>
    <a href="/pay/${reference}?amount=100">Pay one naira</a>
    <a href="/return/${reference}">Return without paying</a>
    <a href="${here(payment.metadata.cancel_action)}">Cancel</a>`);
}).listen(Number(port), "127.0.0.1");
