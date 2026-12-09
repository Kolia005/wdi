// Look up identities only on Roblox. A place may be a subplace of the universe.
function id(value) {
    if (typeof value !== "string" && typeof value !== "number") return null;
    const text = String(value);
    return /^[1-9]\d{0,15}$/.test(text) && Number.isSafeInteger(Number(text)) ? text : null;
}

function creator(type, target) {
    const targetId = id(target);
    return targetId && (type === "User" || type === "Group") ? { type, targetId } : null;
}

async function resolveRobloxOwner(place, universe, read) {
    const placeId = id(place);
    let universeId = id(universe);
    const reject = (status, error) => ({ universeId: null, ownerId: null, status, error });
    if ((place != null && !placeId) || (universe != null && !universeId) || (!placeId && !universeId)) {
        return reject(400, "Invalid place or universe ID");
    }

    if (placeId) {
        const mapping = await read(`https://apis.roblox.com/universes/v1/places/${placeId}/universe`);
        const mapped = id(mapping?.universeId);
        if (!mapped) return reject(503, "Roblox place mapping unavailable");
        if (universeId && mapped !== universeId) return reject(400, "Place and universe do not match");
        universeId = mapped;
    }

    const games = await read(`https://games.roblox.com/v1/games?universeIds=${universeId}`);
    const game = Array.isArray(games?.data) ? games.data.find(item => id(item?.id) === universeId) : null;
    let record = creator(game?.creator?.type, game?.creator?.id);
    if (!record) {
        // Games can return a restricted placeholder with both IDs zero. Develop
        // identifies the universe creator even if the calling place is a subplace.
        const details = await read(`https://develop.roblox.com/v1/universes/${universeId}`);
        if (id(details?.id) === universeId) record = creator(details.creatorType, details.creatorTargetId);
    }

    let ownerId = null;
    if (record?.type === "User") ownerId = record.targetId;
    if (record?.type === "Group") {
        const group = await read(`https://groups.roblox.com/v1/groups/${record.targetId}`);
        if (id(group?.id) === record.targetId) ownerId = id(group.owner?.userId);
    }
    return { universeId, ownerId };
}

module.exports = resolveRobloxOwner;
