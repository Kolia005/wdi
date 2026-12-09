// Server-side Roblox owner resolution + entitlement lookup (modern APIs).
// Shared by /verify and /resign. The old getGameOwner.js used the retired api.roblox.com.
const axios = require("axios");

const Client = require("../../model/Client.js");
const Product = require("../../model/Product.js");
const Whitelist = require("../../model/Whitelist.js");

const resolveRobloxOwner = require("./resolveRobloxOwner.js");
const TIMEOUT = 5000;

async function readRoblox(url) {
    try {
        const response = await axios.get(url, { timeout: TIMEOUT, maxRedirects: 0 });
        return response.data;
    } catch {
        return null;
    }
}

function resolveOwner(place, universe) {
    return resolveRobloxOwner(place, universe, readRoblox);
}

// Every product name this owner is licensed for (their full entitlement / pack set).
async function fullEntitlement(ownerId) {
    // "0" is the Studio-test / failed-resolution sentinel — NEVER treat it as a real licensed owner
    // (a client with roblox="0" must not license every game whose owner can't be resolved).
    if (!ownerId || String(ownerId) === "0") return [];
    const client = await Client.findOne({ roblox: String(ownerId) }).lean();
    if (!client) return [];
    const wls = await Whitelist.find({ client: client._id }).lean();
    const names = [];
    for (const w of wls) {
        const p = await Product.findById(w.product).lean();
        if (p && p.name) names.push(p.name);
    }
    return [...new Set(names)];
}

// Explicit per-universe pack grants (for private/unresolvable games — see model UniverseLicense).
async function universeGrants(universeId) {
    if (!universeId) return [];
    const UniverseLicense = require("../../model/UniverseLicense.js");
    const doc = await UniverseLicense.findOne({ universe: String(universeId) }).lean();
    return (doc && Array.isArray(doc.packs)) ? doc.packs : [];
}

module.exports = { resolveOwner, fullEntitlement, universeGrants };
