/**
 * PropReports Exact Execution Fee Engine
 *
 * Formulas verified against 368,406 executions & 84,861 trades in PropReports:
 *  - Commission (comm): ROUND(qty * 0.00575, 4) per fill (all sides)
 *  - SEC Fee (sec):     CEIL(qty * price * 0.0000206, $0.01) per sell/short fill (min $0.01)
 *  - TAF Fee (taf):     CEIL(qty * 0.000195, $0.01) per sell/short fill (min $0.01)
 *  - Clearing (clr):    ROUND(qty * 0.001, 4) per fill (all sides)
 *  - CAT Fee (cat):     ROUND(qty * 0.000048, 4) per fill (all sides)
 *  - NSCC Fee (nscc):   $0.009 flat per fill (all sides)
 *  - ECN Fee (ecn):     qty * empirical route rate (44-route schedule from firm data)
 */

export const DEFAULT_COMM_RATE = 0.00575;
export const DEFAULT_ECN_FALLBACK_RATE = 0.0015;

export const ROUTE_ECN_RATES = {
  NSDQ: 0.000561,
  ARCA: 0.000394,
  SIGMAX: 0.002300,
  NSX: 0.003700,
  EDGX: 0.000260,
  IEXG: 0.001320,
  BATS: 0.000104,
  MEMX: 0.000279,
  CHX: 0.004264,
  NQBX: 0.003519,
  BOSX: 0.003519,
  NYSE: 0.000678,
  BATY: 0.003196,
  NHDO: 0.002800,
  LTSE: 0.001116,
  MXPEQ: 0.000240,
  EDGA: 0.000065,
  AMEX: -0.000016,
  SMART: 0.001462,
  NHWK: 0.002800,
  DARKVPS: 0.003000,
  NQPX: -0.000849,
  '24XEQ': 0.003700,
  MLXN: 0.002800,
  TEXASSE: 0.003700,
  HIDS: 0.000376,
  ATMID: 0.002800,
  BATYRO: 0.003040,
  JPMA: 0.002800,
  JPMATS: 0.002800,
  NITE: 0.002800,
  ONEC: 0.002800,
  ROUX: 0.003583,
  MAKE: 0.003600,
  CBX: 0.002800,
  CBRA: 0.003600,
  MSCO: 0.002800,
  WORK: 0.003600,
  DBAX: 0.002800,
  SMAT: 0.000076,
  PDQDARKA: 0.002800,
  DQOP: 0.004019,
  XMAX: 0.004300
};

function round4(val) {
  return Math.round((val + Number.EPSILON) * 10000) / 10000;
}

function ceilCents(val) {
  if (val <= 0) return 0;
  // Guard floating-point imprecision (e.g. 1.0000000000000002 -> 1.00 -> $0.01)
  const cents = Math.ceil(Number((val * 100).toFixed(6)));
  return Math.max(0.01, cents / 100);
}

export function getRouteEcnRate(route) {
  if (!route) return DEFAULT_ECN_FALLBACK_RATE;
  const upper = String(route).toUpperCase().trim();
  if (upper in ROUTE_ECN_RATES) {
    return ROUTE_ECN_RATES[upper];
  }
  return DEFAULT_ECN_FALLBACK_RATE;
}

/**
 * Computes exact per-fill PropReports fees for an array of execution fills.
 * Each execution expects: { action: 'Bought'|'Sold', execQty, execPrice, route }
 */
export function computeExecutionFees(executions, commRate = DEFAULT_COMM_RATE) {
  if (!Array.isArray(executions) || executions.length === 0) {
    return {
      comm: 0,
      ecn: 0,
      sec: 0,
      taf: 0,
      clr: 0,
      cat: 0,
      nscc: 0,
      total: 0,
      totalFills: 0,
      sellFills: 0,
      totalExecQty: 0
    };
  }

  let comm = 0;
  let ecn = 0;
  let sec = 0;
  let taf = 0;
  let clr = 0;
  let cat = 0;
  let nscc = 0;
  let totalFills = 0;
  let sellFills = 0;
  let totalExecQty = 0;

  for (const ex of executions) {
    if (!ex) continue;
    const qty = Number(ex.execQty ?? ex.qty) || 0;
    const price = Number(ex.execPrice ?? ex.price) || 0;
    if (qty <= 0) continue;

    totalFills++;
    totalExecQty += qty;

    comm += round4(qty * commRate);
    ecn += qty * getRouteEcnRate(ex.route);
    clr += round4(qty * 0.001);
    cat += round4(qty * 0.000048);
    nscc += 0.009;

    const act = String(ex.action || '').toUpperCase();
    const isSell = act === 'SOLD' || act === 'SELL' || act === 'SLD' || act === 'S' || act === 'T' || act === 'SHORT';
    if (isSell) {
      sellFills++;
      if (price > 0) {
        sec += ceilCents(qty * price * 0.0000206);
      }
      taf += ceilCents(qty * 0.000195);
    }
  }

  comm = round4(comm);
  ecn = round4(ecn);
  sec = Math.round(sec * 100) / 100;
  taf = Math.round(taf * 100) / 100;
  clr = round4(clr);
  cat = round4(cat);
  nscc = round4(nscc);

  const total = Math.round((comm + ecn + sec + taf + clr + cat + nscc) * 100) / 100;

  return {
    comm,
    ecn,
    sec,
    taf,
    clr,
    cat,
    nscc,
    total,
    totalFills,
    sellFills,
    totalExecQty
  };
}
