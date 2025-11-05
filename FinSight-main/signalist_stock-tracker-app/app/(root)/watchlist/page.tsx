import { auth } from '@/lib/better-auth/auth';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getWatchlistSummaryByEmail } from '@/lib/actions/watchlistSummary.actions';
import { getBrokerConnectionForCurrentUser, fetchBrokerHoldings, fetchBrokerWatchlist, getBrokerLoginUrl, storeBrokerCredentials, loginWithStoredCredentials, autoLoginWithCredentials, deleteStoredCredentials, initiateWebsiteLogin } from '@/lib/actions/broker.actions';
import { getHoldingsPerformanceSummary, getWatchlistTrendsAnalysis } from '@/lib/actions/performanceSummary.actions';
import BrokerConnectionModal from '@/components/BrokerConnectionModal';

export default async function WatchlistPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.email) redirect('/sign-in');

  const email = session.user.email as string;

  // Safely fetch summary even if DB/network is down
  let summary = 'Unable to load summary right now.';
  let symbols: string[] = [];
  try {
    const res = await getWatchlistSummaryByEmail(email);
    summary = res.summary;
    symbols = res.symbols;
  } catch (e) {
    summary = 'Unable to load summary due to a temporary backend issue.';
    symbols = [];
  }

  // Safely check broker connections and data
  let connections: any[] = [];
  let allHoldings: any[] = [];
  let allWatchlistSymbols: string[] = [];
  let performanceSummary = '';
  let trendsAnalysis = '';
  
  try {
    const rawConnections = await getBrokerConnectionForCurrentUser() || [];
    // Convert MongoDB documents to plain objects for client components
    connections = rawConnections.map(conn => ({
      broker: conn.broker,
      userId: conn.userId,
      isCredentialsStored: conn.isCredentialsStored || false,
      needsWebsiteLogin: conn.needsWebsiteLogin || false,
      lastLoginAt: conn.lastLoginAt?.toISOString() || new Date().toISOString(),
      createdAt: conn.createdAt?.toISOString() || new Date().toISOString(),
      updatedAt: conn.updatedAt?.toISOString() || new Date().toISOString(),
    }));
  } catch {}
  
  try {
    const userId = session.user.id as string;
    for (const conn of connections) {
      try {
        const holdings = await fetchBrokerHoldings(conn.broker, userId);
        const watchlistSymbols = await fetchBrokerWatchlist(conn.broker, userId);
        allHoldings.push(...(holdings || []));
        allWatchlistSymbols.push(...(watchlistSymbols || []));
      } catch {}
    }
    
    // Generate AI summaries if we have data
    if (allHoldings.length > 0) {
      try {
        const rawConnections = await getBrokerConnectionForCurrentUser() || [];
        const perfSummary = await getHoldingsPerformanceSummary(userId, rawConnections[0]?.broker || 'zerodha');
        performanceSummary = perfSummary.summary;
      } catch {}
    }
    
    if (allWatchlistSymbols.length > 0) {
      try {
        const trends = await getWatchlistTrendsAnalysis(userId, Array.from(new Set(allWatchlistSymbols)));
        trendsAnalysis = trends.summary;
      } catch {}
    }
  } catch {}

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-gray-200">Watchlist</h1>
        <span className="text-sm text-gray-500">{symbols.length > 0 ? `${symbols.length} symbols` : 'No symbols'}</span>
      </div>

      {symbols.length === 0 ? (
        <p className="text-gray-400">Your watchlist is empty. Add stocks to see a summary here.</p>
      ) : (
        <div className="rounded-md border border-gray-700 p-5 bg-[#111111]">
          <h2 className="text-lg font-medium text-gray-100 mb-3">AI Summary</h2>
          <div className="prose prose-invert max-w-none whitespace-pre-wrap">{summary}</div>
        </div>
      )}

      <div className="rounded-md border border-gray-700 p-5 bg-[#111111] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium text-gray-100">Broker Connections</h2>
          <BrokerConnectionModal
            connections={connections}
            onConnect={async (broker) => {
              'use server';
              const url = await getBrokerLoginUrl(broker as any);
              if (url) {
                // Return the URL for client-side redirection
                return url;
              }
              return '';
            }}
            onStoreCredentials={async (broker, credentials) => {
              'use server';
              const userId = session.user.id as string;
              await storeBrokerCredentials(broker as any, userId, credentials);
            }}
            onAutoLogin={async (broker, credentials) => {
              'use server';
              const userId = session.user.id as string;
              await autoLoginWithCredentials(broker as any, userId, credentials);
            }}
            onLoginWithStored={async (broker, otp) => {
              'use server';
              const userId = session.user.id as string;
              await loginWithStoredCredentials(broker as any, userId, otp);
            }}
            onDeleteCredentials={async (broker) => {
              'use server';
              const userId = session.user.id as string;
              await deleteStoredCredentials(broker as any, userId);
            }}
            onInitiateWebsiteLogin={async (broker) => {
              'use server';
              const userId = session.user.id as string;
              await initiateWebsiteLogin(broker as any, userId);
            }}
          >
            <button className="px-3 py-2 rounded-md bg-yellow-500 text-black font-medium">
              Connect Broker
            </button>
          </BrokerConnectionModal>
        </div>

        {connections.length > 0 ? (
          <div className="space-y-4">
            {connections.map((conn, idx) => (
              <div key={idx} className="border border-gray-600 rounded p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-medium text-gray-200 capitalize">{conn.broker}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-green-400">
                      {conn.isCredentialsStored ? 'Credentials Stored' : 'Connected'}
                    </span>
                    {conn.isCredentialsStored && (
                      <button 
                        onClick={async () => {
                          'use server';
                          const userId = session.user.id as string;
                          await deleteStoredCredentials(conn.broker as any, userId);
                        }}
                        className="text-xs text-red-400 hover:text-red-300"
                        title="Delete stored credentials"
                      >
                        🗑️
                      </button>
                    )}
                  </div>
                </div>
                <div className="text-xs text-gray-400">
                  Last login: {new Date(conn.lastLoginAt).toLocaleDateString()}
                </div>
              </div>
            ))}
            
            <div className="grid md:grid-cols-2 gap-5">
              <div>
                <h3 className="text-md font-medium text-gray-300 mb-2">Holdings ({allHoldings.length})</h3>
                {allHoldings.length > 0 ? (
                  <ul className="list-disc pl-5 space-y-1 text-gray-300 max-h-40 overflow-y-auto">
                    {allHoldings.map((h: any, idx: number) => (
                      <li key={idx}>
                        {h.tradingsymbol || h.symbol || h.instrument_key} — 
                        Qty: {h.quantity || h.qty} — 
                        Avg: {h.average_price || h.avg_price}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-gray-500">No holdings data</p>
                )}
              </div>
              <div>
                <h3 className="text-md font-medium text-gray-300 mb-2">Watchlist ({allWatchlistSymbols.length})</h3>
                {allWatchlistSymbols.length > 0 ? (
                  <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto">
                    {Array.from(new Set(allWatchlistSymbols)).map((s: string) => (
                      <span key={s} className="px-3 py-1 rounded-full bg-[#1a1a1a] text-gray-300 border border-gray-700 text-xs">
                        {s}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500">No watchlist data</p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-gray-400">No broker connections yet. Click "Connect Broker" to get started.</p>
        )}
      </div>

      {/* Performance Analysis Section */}
      {performanceSummary && (
        <div className="rounded-md border border-gray-700 p-5 bg-[#111111]">
          <h2 className="text-lg font-medium text-gray-100 mb-3">📊 Holdings Performance Analysis</h2>
          <div className="prose prose-invert max-w-none whitespace-pre-wrap text-gray-300">
            {performanceSummary}
          </div>
        </div>
      )}

      {/* Trends Analysis Section */}
      {trendsAnalysis && (
        <div className="rounded-md border border-gray-700 p-5 bg-[#111111]">
          <h2 className="text-lg font-medium text-gray-100 mb-3">🔮 Future Trends & Opportunities</h2>
          <div className="prose prose-invert max-w-none whitespace-pre-wrap text-gray-300">
            {trendsAnalysis}
          </div>
        </div>
      )}

      {symbols.length > 0 ? (
        <div>
          <h3 className="text-md font-medium text-gray-300 mb-2">Symbols</h3>
          <div className="flex flex-wrap gap-2">
            {symbols.map((s) => (
              <span key={s} className="px-3 py-1 rounded-full bg-[#1a1a1a] text-gray-300 border border-gray-700">{s}</span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}


