const test = require("node:test");
const assert = require("node:assert/strict");
const resolve = require("../src/http/util/resolveRobloxOwner");

const mapping = "https://apis.roblox.com/universes/v1/places/11/universe";
const games = "https://games.roblox.com/v1/games?universeIds=22";
const details = "https://develop.roblox.com/v1/universes/22";
const group = "https://groups.roblox.com/v1/groups/33";
function fixture(records) {
    return async url => {
        assert.ok(Object.hasOwn(records, url), `Unexpected request: ${url}`);
        return records[url];
    };
}
const portsmouth = {
    [mapping]: { universeId: 22 },
    [games]: { data: [{ id: 0, creator: { type: "Group", id: 0 }, isContentRestricted: true }] },
    [details]: { id: 22, rootPlaceId: 99, creatorType: "Group", creatorTargetId: 33 },
    [group]: { id: 33, owner: { userId: 44 } },
};

test("restricted universe, including subplaces, resolves to its current group owner", async () => {
    for (const pair of [["11", "22"], ["11", null], [null, "22"]]) {
        assert.deepEqual(await resolve(...pair, fixture(portsmouth)), { universeId: "22", ownerId: "44" });
    }
});

test("public user and group games still resolve through Games", async () => {
    for (const type of ["User", "Group"]) {
        const records = {
            [games]: { data: [{ id: 22, creator: { type, id: 33 } }] }, [group]: portsmouth[group],
        };
        assert.equal((await resolve(null, "22", fixture(records))).ownerId, type === "User" ? "33" : "44");
    }
});

test("bad input, wrong universe and missing mapping stop before any owner lookup", async () => {
    for (const place of ["0", "-2", ["11"], "1/2", "9007199254740993"]) {
        assert.equal((await resolve(place, "22", fixture({}))).status, 400);
    }
    const mismatch = await resolve("11", "22", fixture({ [mapping]: { universeId: 23 } }));
    assert.equal(mismatch.status, 400);
    assert.equal(mismatch.universeId, null);
    assert.equal((await resolve("11", "22", fixture({ [mapping]: null }))).status, 503);
});

test("unavailable, mismatched, and zero owner records never confer an owner's packs", async () => {
    for (const changes of [
        { [details]: null }, { [details]: { ...portsmouth[details], id: 23 } },
        { [details]: { ...portsmouth[details], creatorTargetId: 0 } },
        { [group]: null }, { [group]: { id: 34, owner: { userId: 44 } } },
        { [group]: { id: 33, owner: null } }, { [group]: { id: 33, owner: { userId: 0 } } },
    ]) {
        assert.deepEqual(await resolve("11", "22", fixture({ ...portsmouth, ...changes })), {
            universeId: "22", ownerId: null,
        });
    }
});
