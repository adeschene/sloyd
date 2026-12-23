# Sloyd — module map

> Split out of `CLAUDE.md` on 2026-10-20: the annotated source tree, as maintained. `CLAUDE.md`
> keeps a short index. The per-file rules not covered by an invariant (moved here 2026-10-26) are
> at the end, in full: they are rules, not annotation. Where a file's own doc comment is the stated single
> source of truth, read it there. Rules are in `docs/invariants.md` (`inv N`).


## The document's top-level fields

(Moved from `CLAUDE.md` 2026-12-07.) A document is
`{ version, name, units, stock, guides, boards, instances, definitions, shapes, materials, bandTypes, hardwareTypes, hardware, views, dimensions }`
(`document/types.ts`).

## The ONE homes

(Moved from `CLAUDE.md` 2026-11-29, unchanged; keep it current with the tree below.)

| Concern | Home |
|---|---|
| lengths ↔ text | `units/length.ts` (inv 52); nominal names `units/nominal.ts` |
| schema, load, migrate, ids | `document/types.ts`, `document.ts` (inv 11, 33), `ids.ts` |
| turns, extents | `document/geometry.ts` `axisFrame` (inv 44, 2) |
| composition, walk, write-back | `frames.ts`, `tree.ts`, `treeEdit.ts` (inv 46) |
| shapes / links | `shapes.ts`, `links.ts`, `linksToShapes.ts` (inv 45) |
| rectangular cuts | `cuts.ts` (inv 40) |
| angle cuts | `angleCuts.ts`; AI `angleWorld.ts` / `taperWorld.ts` (inv 48, 59) |
| holes | `holes.ts`, `holeFaults.ts`, tilt `holeTilt.ts`, `holeRebase.ts`, `legSockets.ts`, stretchers `stretchers.ts`; cam `camBolt.ts` `camPartners`, `camJoint.ts`; AI `holeWorld.ts` (inv 50, 60); far-side counterbore (fu 572, schema 65): `holes.ts` `exitDefault`/`defaultBoltAndNut`, the panel `Holes.tsx` (`Counterbore the far side`, `Far diameter`, `Far depth`, the Bolt and nut preset), `PartDiagram.tsx` (the exit drawn stepped), `grainTiling.ts` (the exit piece's mesh and annulus); holes open at an edge (fu 331, schema 69): `HoleRow.open` / `Hole.open` (`holes.ts` `openPlain`, the row-local legality), `holeFaults.ts` `openNotch` (THE predicate: which edge an open hole opens at; pure geometry, read by every drawing reader), the `breaks-out` exemption in `holeFaults` (adds bands, cam pairs, end-cut entry), `boxPlanes`, `notchLines` (the side-face lines), `cutHoleRims` (rims clipped); `bodies.ts` `edgesOf` (the stock edges across a notch cut, `withoutRunOutSlots`); `holeDrawing.ts` (Plans lines clipped); `diagram.ts` (`DiagramHole.open`, a seen side's `open` and chord span) and `PartDiagram.tsx` (outline masked, circle clipped); `snapPoints.ts` (the notch's corners, exact circle); `holeText.ts` `openEdges` (the bench line's `, open at …`), `featureKeys.ts` (`, open at the edge`); the store's `HOLE_OPEN_NOT_PLAIN`; the panel's `Open at the edge`; reamed (tapered) rows (fu 449, schema 70): `holes.ts` (`taperPlain`, `validTaper`, `radiusAlong`, `widest`, `closingRadius`, `coneGenerators`/`coneSilhouettes`), `holeFaults.ts` (`too-deep` with `taper`), `holeText.ts` (`taperWords`), the store's `TAPER_BOUND`/`TAPER_NOT_PLAIN`, the panel's `Taper` (a row's and the Bore leg sockets form's), `legSockets.ts` (underside entry, fitted shoulders); refused by `dowelRow`, `camBolt` `plain`, `camJoint`, `stretchers` `usedRow`, `holeWorld` `sameHoles`; plugs drawn (fu 1085, no schema): `holeFaults.ts` `pluggedEnds`/`openPieces` (THE decider: a plugged counterbore end in the stock is drawn filled), read by `holeVoid` (the plugged piece omitted, the bore capped), `cutHoleRims` (no step ring; takes `checks?`), `section.ts` `boredPieces`, `holeDrawing.ts` `headedLines` (`SquarePlug`: the mouth ring alone, never `into`), `snapPoints.ts` (no floor snap), `grainTiling.ts` `holeMesh` (no wall or step, the bore closed by an inward disc) and `plugFacesMesh` (the flush disc, face UVs, grouped by wood), `BoardMesh.tsx` (`GeoItem.wood`: plug discs drawn in the plug wood's grain, `catalog.color` in JSX); `plugs.ts` `hasPlugs` gates the stock checks; the part diagram (`diagram.ts`, `PartDiagram.tsx`) never reads a plug; heads that meet (fu 1091, no schema): `holes.ts` `headsMeet` (THE decider of the drawn union), read by `holeRims`, `holeDrawing.ts` `meetLines`, `grainTiling.ts` (the union branch, `cuttingPieces`), `holeFaults.ts` `holeVoid`, `snapPoints.ts` (the step's centre only), `diagram.ts` (`DiagramHoleSide.meet`, a face view's narrowest `r`) and `PartDiagram.tsx`; fu 1100 (e): `holeFaults.ts` `airHoles` (a plugged hole's `openPieces`, every other hole as itself) is what guide face hits (`lineFaces.ts`) and `cuts.ts` `stockProbe` test `insideHole` against, so a plug is wood to them too |
| curves | `curves.ts`; AI `curveWorld.ts`, `curveDesignFaults.ts` (inv 53) |
| edge profiles | `profiles.ts`, `profilePath.ts`, `sweep.ts` and kin; AI `profileWorld.ts` (inv 48, 53) |
| hardware | `hardwareModel.ts`, `hardware.ts` (inv 55) |
| exploded view | `explode.ts` `jointDirections`; joints made of plain cuts `housings.ts` (inv 47), a beveled part read on `contactSolids` (fu 1240) |
| edge banding | `bandModel.ts`, `banding.ts`; AI `bandWorld.ts` (inv 54) |
| proud allowance (what is cut past a jointed end) | `proud.ts` (inv 72); words `proudText.ts` |
| box joints | `boxJoints.ts` (`fingerCorners`, the ONE corner pairing), `boxPins.ts` (pins, fu 490), `fingerCornerKeys.ts` (the printed-set lookup), `boxJointText.ts`, `resizeEnd.ts`; write-back `treeEdit.ts` `writeBackParts`; Refine/Repair `fingerClaim.ts`; joinery's caller (trial `generate/joints/alreadyJoined.ts` `cornerTrial(BOX)`, build `generate/joints/cornerBuild.ts` `buildCorners(BOX)`, kinds `cornerKinds.ts`, fu 488, fu 501) (inv 61) |
| corner joints (shared) | `cornerPlan.ts`; keep predicate `leanKeep.ts` `cornerJointed`; `jointClear.ts`, `jointOverlap.ts` (inv 61, 62) |
| dovetails | `dovetails.ts`, layout and J span `dovetailModel.ts` (`dovetailSpan`), `cornerPlan.ts`; joinery's caller (`cornerTrial(DOVETAIL)`, `buildCorners(DOVETAIL)`, `cornerKinds.ts` `DOVETAIL`, fu 501) (inv 62) |
| lean, and a level part's angle in plan (`swing`) | `lean.ts`, `levelEnds.ts`, `worldBounds.ts`; words `offAxisText.ts` (inv 57, 59) |
| aprons, dowel joints | `aprons.ts` (all three joints: dowels, tenons, loose — the loose branch through `looseTenonPlan`, fu 674), `apronText.ts`; `dowelJoints.ts`; entering bore `holeFaults.ts` `cutEntry` (inv 66) |
| rect tenons, mortises | in a panel groove: `mortiseGroove` (`mortises.ts`), the rail's own groove `withoutOwnGrooves` (`rectTenons.ts`), the seat `grooveSeatFault`/`standsBeside` (`mortiseJoints.ts`), fu 759; `rectTenons.ts` (a round tenon's section: `tenonSectionRing`, `tenonHalfSpaces`, fu 926), `mortises.ts` (round ends: `roundEnded`, fu 898); the stadium `stadiumRings` in `hulls.ts` (both read it), its true normal `stadiumNormal` beside it (shading only: `bodies.ts` `tenonSurfaceNormal`, `grainTiling.ts` `mortisesMesh`; fu 1101; a round loose tenon's half, `halfGeometry.ts`, fu 1102); a round tenon's Plans silhouettes `rectTenonDrawing.ts` (a tapered round tenon's too, fu 449; its bodies `bodies.ts`' `taperedTenonPlanes`); the joint `mortiseJoints.ts`; hand grow `tenonGrow.ts`, fit `mortiseFit.ts`; text `rectTenonText.ts` (inv 67) |
| miter slots, splines | `miterSlots.ts`, `miterSlotFaults.ts` (`throughSlotPieces`, `slotCore`); a through slot in a shaped edge `slotSolids.ts` (fu 790); joint, planner, halves `splines.ts`; text `splineText.ts`; `hulls.ts`; `panels/SplineMiters.tsx` (inv 68) |
| dowelled miters | `dowelledMiters.ts`, `dowelText.ts`; Again/Remove `dowelAgain.ts`; `panels/DowelMiters.tsx` (inv 50, 66) |
| miter keys | `miterKeys.ts` (`keyPrism`), `miterKeyFaults.ts`; joint, planner, halves `keyedMiters.ts`; room beside slots `keySlots.ts` (fu 802); an eased corner's kerf `keySolids.ts` (fu 804); text `keyText.ts`; `panels/KeyMiters.tsx` (inv 69) |
| biscuits | sizes `biscuitModel.ts`; joint `splines.ts` `biscuitJoints`; planner, again, remove `biscuits.ts`; `panels/BiscuitMiters.tsx` (invs 55, 68; lens, allowance, rows, text, keys: `docs/module-map.md`) |
| butt biscuits | `biscuitSlots.ts`, decider `biscuitSlotFaults.ts`; joint `biscuitJoints`; planner, again, remove `biscuits.ts`; `panels/BiscuitJoints.tsx` (inv 70; helpers: `docs/module-map.md`) |
| Dominos (bought loose tenons) | the table `dominos.ts`; THE decision `looseTenons.ts` `dominoOf`; count `hardware.ts` `dominoPairs`; text `looseTenonText.ts` (invs 55, 71) |
| loose tenons | joint, gate, derived tenon, fills, partners `looseTenons.ts`; planner `looseTenonPlan.ts`; text `looseTenonText.ts`; `panels/LooseTenons.tsx`; the three picks `panels/LooseTenonPicks.tsx` (shared with the Apron section); the clearance `mortises.ts` `mortiseClearance`; joinery's caller (trial `generate/joints/alreadyJoined.ts` `looseTrial`, build `generate/joints/looseBuild.ts` `buildLoose`, fu 905 r2) (inv 71) |
| frame and panel | recogniser and planner `panelFrames.ts`; words `panelFrameText.ts`; `panels/PanelFrame.tsx`; the store's `framePanel` (fu 1223; muntins fu 1226 (a), cross-pieces fu 1230 (b), rabbets fu 1226 (c); the panels' material fu 1232 (b), the stops fu 1232 (a), stub tenons fu 1226 (b): recogniser `stubTenons.ts`; mitered frames fu 1226 (d), their corners by `splines.ts` `findCorners`; raised panels fu 1240, their edges `angleCuts.ts` `raisedEdges`) |
| sliding dovetails | recogniser and socket faults `slidingJoints.ts`; planner and Remove `slidingDovetails.ts`; words `slidingDovetailText.ts`; the socket's geometry `cuts.ts` `undercutPieces`, its reach `reachedRegion`; the tail `rectTenons.ts` `isTail`, `neckOf`; `panels/SlidingDovetails.tsx`; set aside by Refine and Repair `leanKeep.ts` `claimedCutIds` (inv 67, fu 500) |
| drawbore pins | each half's own bore (`tenonPinFaults`/`tenonPinHoles`/`tenonPinAxis` `rectTenons.ts`, `mortisePinFaults`/`mortisePinHoles`/`mortisePinAxis` and each bore's place `pinBores` `mortises.ts`), the drawn bores `drawbore.ts` `pinHoles`, the recogniser `mortiseJoints.ts` `drawbore`, the one writer `store.ts` `setDrawbore` (the shared-storage closure), the block `panels/RectTenons.tsx` `DrawborePin` (inv 50, 67; fu 711); the stopped pin (fu 1058): `Mortise.pinDepth`, its faults in `mortisePinFaults` (`pinFarWall`, `MIN_PIN_SKIN`), the covered-mouth note and the target's default side and depth `pinPlace.ts` (`pinMouthCover`, `defaultPinPlace`, `stoppedPinDepth`); the decision `drawborePlan.ts` (`drawborePlan`, the ONE closure walk `drawboreClosure`, the closure-wide default `defaultDrawborePlace`, and the carry onto a planner's NEW joint `carryDrawbore`, fu 1062, through `drawborePlan`); two pins per tenon (fu 1063): `pinSpacing` on both halves, the pair's defaults `drawbore.ts` (`defaultPinSpacing`, `defaultPairOffset`), the panel's Pins/Spacing; a drawbore select's refusal under its own select (fu 1066, `DrawborePin`); twoPins.test.ts, store.twoPins.test.ts; a staggered pair (fu 1064): `pinStagger` on both halves, each bore's `(offset, at)` `pinBores`, the σ rule `mortiseJoints.ts` `pinSense` (read by `drawbore`, `drawborePlan` and the panel), the panel's Stagger; pinStagger.test.ts, store.pinStagger.test.ts |
| wedges (as cut-list pieces) | the blank (`Wedge`, `wedgesOf`, `hasWedges`) and the unwedged twin `unwedged` `wedges.ts`; the fill `weight.ts` `wedgeFills` (inv 63: its twin's wood, exact; a picked wood moves each tenon's own kerf wood to it, fu 1053); rows `cutlist.ts` `wedges`; Buying `purchase.ts`; text and the size as cut (`wedgeCut`, a fox wedge's rounded down, fu 753) `wedgeText.ts` (fu 751); a flared mortise's wedges `wedges.ts` `flaredWedge`; the stored pick `RectTenon.wedgeMaterial` / `wedgeFat` (schema 56, fu 1053), its panel `RectTenons.tsx` |
| pegs (as cut-list pieces) | a drawbored joint's peg blank, rect or round (fu 1108: a pinned or drawbored round joint's, its wood the socket row's `HoleRow.pegMaterial`, schema 75) (`Peg`, `pegsOf`, `hasPins`, `PEG_DRIVE`, `PEG_OVER`) `pegs.ts` (derived, nothing stored, no weight: a bore never enters a body); rows `cutlist.ts` `pegs`; Buying `purchase.ts` (layouts `kind: 'pegs'`); text `pegText.ts` (fu 1057); the peg wood is the mortised part's unless picked: `Mortise.pegMaterial` (schema 60, fu 1067: a SOLID id beside the pin group; written only by `drawborePlan`, carried by Fit again's `keepMortisePin` and `carryDrawbore`, compared by `keepsEveryPin`), its panel the Drawbore pin block's `Peg wood` (`RectTenons.tsx`), which notes an unpicked sheet-good default (`pegSheetNote`, `rectTenonText.ts`; fu 1072: a note only, nothing written) |
| plugs (as cut-list pieces) | a plugged counterbore's plug blank (`Plug`, `plugsOf`, `hasPlugs`, `PLUG_PROUD`) `plugs.ts` (fu 573, schema 64: the row stores only `plug: true`, on a counterbore only; derived, nothing counted stored, no weight, NOT packed in Buying); rows `cutlist.ts` `plugs` (rows only, no pieces); text `plugText.ts`; the loader drops a stray `plug` (`validateHoleRows`), the store refuses one (`plugged`, `Only a counterbore takes a plug.`) and clears it when the head changes or goes; the panel `Plugged` checkbox (`Holes.tsx`); the bench line `, plugged` (`holeHeadText`); a picked plug wood (fu 1084, schema 67): `HoleRow.plugMaterial` (a solid id, only beside `plug`), the loader's rules in `validateHoleRows` (non-string drops the row; stray, unknown or sheet id drops the key), the store's `plugged` (`PLUG_WOOD_NOT_SOLID`, `A plug is cut from solid wood.`; the wood goes with the plug), `materialUses`, the `Plug wood` select (`Holes.tsx`, solid woods only, `Same as the part`), which notes an unpicked sheet-good default (`plugSheetNote`, `plugText.ts`; fu 1097, fu 1072's analogue: a note only, nothing written); a plug in the far-side counterbore (fu 1087, schema 68): `HoleRow.exitPlug` (only beside `exitHead: 'counterbore'`; `plugsOf` adds a blank per hole from the exit counterbore, `hasPlugs` reads either end; the row's one `plugMaterial` covers both), the store's `plugged` (`Only a far-side counterbore takes a far plug.`; cleared with the exit counterbore), the `Far side plugged` checkbox and the bench line's far `, plugged`; tests `exitPlug.test.ts`, `store/store.exitPlug.test.ts`, `plugs.test.ts`, `plugWood.load.test.ts`, `store/store.plugs.test.ts`, `store/store.plugWood.test.ts`, `panels/Holes.plug.test.tsx`, the CutList test's Plugs block |
| false fronts | gate, planner `falseFront.ts` (`falseFrontFace`, `falseFrontPlan`); text `falseFrontText.ts`; store `addFalseFront`; `panels/FalseFront.tsx` (fu 641; inv 55 for the screw links) |
| shoulders (where a part's run ends) | `shoulders.ts` (`endShoulder`, `runOf`; fu 417) |
| where a Bow or Rounded corner sits, and its run-aware writers (fu 417) | `curvePlace.ts` (`bowPlace`, `cornerPlace`, `bowOnRun`, `cornerOnRun`, `defaultBowOnRun`, `defaultCornerOnRun`, `defaultCornersOnRun`, `curveAsOnRun`) |
| round (turned) stock (fu 477) | `roundStock.ts` (recogniser, turning, another diameter, what it would break), copy `roundStockText.ts`, the writer `store.ts` `setRound` (inv 53; a round rung: inv 60) |
| round tenons, the joint | `roundTenons.ts`, `tenonJoints.ts`, `tenonText.ts`; tolerances `checkTolerances.ts` (inv 58); TAPERED tenons (fu 449, schema 70) and WEDGED ones (fu 1099 (b), schema 72): `roundTenons.ts` `bodyTenons` (the ones built as bodies; `taperedTenons` retired), bodies `bodies.ts` (the kerf `roundKerf`, private; its wood `roundKerfWood`) (`taperedTenonPlanes`, `tenonSmoothPair`; the ONE cone-facet test `coneFacetOf`, read by the edge rule and `tenonSurfaceNormal`, fu 1099 (g), which also shades a round rect tenon's sides, fu 1101), shaded smooth by `grainTiling.ts` `bodyMesh` (`tenonNormals.test.ts`), drawn `rectTenonDrawing.ts`, the UV memo `grainTiling.ts` `boardUVSignature` (`tt:`), diagram `diagram.ts`/`PartDiagram.tsx`, the panel `RoundTenons.tsx` (`Diameter at the shoulder`, `Taper`) |
| round pins (fu 1099 (d), schema 74) | each half's own bore: the tenon's `roundTenons.ts` (`roundPinHole`, `roundPinFaults`, `tenonPinKeys`), the socket's `socketPins.ts` (`socketPinHole`, `socketPinFaults`; `holes.ts` `hasSocketPin`, `socketPinKeys`); the recogniser `tenonJoints.ts` `roundPin` (`MAX_DRAW`; between bore LINES, fu 1106); staked pins (fu 1106, schema 76): the oblique tenon bore's direction `roundTenons.ts` `tenonPinDir` (its ONE reader) and stored form `foldPin`, the socket's stop `HoleRow.pinDepth` and far wall `socketPins.ts` `socketPinFarWall`, the writer's `pinForm` and `obliqueJoint` (`roundPinPlan.ts`; `Pin runs` offered on every round socket pin with room to stop, a stopped default only on a staked joint); an oblique pin's Plans walls along its bore (`holeDrawing.ts`, lifted by `roundMouthOnSurface`); the decision `roundPinPlan.ts` (`roundPinPlan`, the closure, `defaultRoundPin`, `followPins` (the leg follow's re-pin, called last in `store.ts` `followLegs`, fu 1113; a leg's own Turn, fu 1120 (c)), `followSocketPins` (Bore leg sockets' re-pin, `boreLegSockets`, the pin kept on the leg by `pinOnLeg`, fu 1118; also a seat edit's, `followLegs`, fu 1119, and a leg's own move, fu 1120 (c); both through `repinOne`, which never moves a pin that read pinned going in, `keepsPinned`), `suggestedRoundPin` (the tenon alone, fu 1110 (f)), `roundPinView`); Plans' saddle mouths `roundTenons.ts` `roundMouthOnSurface` (fu 1110 (a)) and the ONE writer `store.ts` `setRoundPin` (`pegWithPin`: a hole edit that drops a socket pin drops its peg wood, fu 1108, and its stop `pinDepth`, fu 1106); the drawn bores `drawbore.ts` `pinHoles`; the pegs `pegs.ts` `pegsOf` (fu 1108; the wood `HoleRow.pegMaterial`, schema 75); words `tenonText.ts` (`ROUND_PIN_*`, `roundPinText`) and `holeText.ts` (`socketPinFaultText`; a stopped pin's `STOPPED_PIN_SHORT`/`STOPPED_PIN_DEEP`, shared with the rect mortise pin, fu 1115); the block `panels/RoundTenons.tsx` `RoundPin`, and `Remove pin` where it cannot reach (an unseated tenon; a socket row in `Holes.tsx`, fu 1110 (d)) (inv 58) |
| bodies and edges | `bodies.ts`, `seams.ts`, `outline.ts` (inv 16, 48) |
| refusals of joinery/Repair; Refine's carry | `featureCarry.ts` (inv 56), `joints/tapers.ts` `joineryRefusal` |
| cut list, nesting, Buying | `cutlist.ts`, `nesting.ts`, `purchase.ts` (glue-ups `gluePlan`), `materials.ts` (inv 18, 19, 22, 23, 49); glass `types.ts` `isGlass`, `materials.ts` `woodIds`/`hasGlass` (fu 1232 (b)) |
| an edge glue-up's strips (stored or derived) | `glueStrips.ts` (`glueStrips`, `glueUpStrips` where a stored one applies, `stockFace`, `GLUE_MAX_STRIPS`, `GLUE_TAG`; fu 556); the stored count `Board.glueUp` (schema 61, SHARED), its panel `GlueUp.tsx` |
| a stored glue-up's seams (drawn) | `glueSeams.ts` (`glueSeams`: the strip planes sliced through the part by `section.ts`' `sliceOutline`; fu 562); drawn by `drawView`'s `seams` and `BoardMesh`'s seam lines, never as edges (inv 16) |
| align / space evenly | `align.ts`, `alignText.ts`; store `alignItems` (its `to`, fu 534), `distributeItems`, `pitchItems` (fu 535), `spaceItems` (fu 536); `panels/AlignSection.tsx` (inv 25) |
| stretch (parametric resize) | `stretch.ts` `stretchPlan`, `stretchPart.ts`, `cuts.ts` `stretchCut`, `stretchText.ts`; `panels/StretchSection.tsx` (inv 64) |
| part labels | `labels.ts` (strings, sticker geometry), `panels/LabelsSheet.tsx` |
| construction lines | `lineModel.ts`, `snapPoints.ts`, `lineFaces.ts`, `visibleGuides`, store `moveGuideLine` (invs 24, 25) |
| placed dimensions | `placedDims.ts` (`dimensionShown`: drawn, so selectable; angles `angleOf`, fu 1204), `dimAnchors.ts` (`anchorsOf`), `planDims.ts` `packPlaced` (inv 65); dragging a line off its points: `dimDrag.ts`, `offsetOf`, store `setDimensionOffset`; the sheet row: `takesRow`, `setDimensionRow` (fu 616); selecting one: store `selectDimension`, `GuidePicker.tsx` (THE click on what is not a part), `dimLabels.ts` `dimLineUnder` (fu 618); every drei `Html` label takes `labelPortal.ts` (fu 1191); live sizes `viewport/liveDims.ts` (fu 258) |
| saved views | `document/views.ts`, `viewCamera.ts`, `ViewsFooter.tsx` (invs 43, 47); views out (fu 541): `panels/captureViews.ts` `viewCapturer` (THE capture loop), store `viewSnapshot` / `showViewForCapture` / `restoreViewSnapshot`, `ViewportHandle.settled` |
| weight | `weight.ts`; text `units/quantity.ts` (inv 63) |
| drawings | `drawing.ts` `drawView` (inv 47), `plans.ts`, `section.ts` (inv 51) |
| section cap snap points, glue seam snap points | `capSnaps.ts` `sectionSnapPointsFor` (fu 349, fu 1075; invs 16, 24, 51): read by `viewport/moveCandidates.ts`, `TapeTool.tsx` and the store's held-point survival (`dropHeldIfGone`, `dropCapPointsIfGone`) |
| X-ray view | store `xray`/`setXray` (view state), `viewport/xray.ts` `fadedFor`, `ViewportControls.tsx` |
| design checks / AI | `designCheck.ts` (inv 38, 39), `generated.ts`, `generate/` (inv 41) |
| state | `store/store.ts` (inv 4, 24, 34, 42–47), `visibility.ts` (inv 43) |
| persistence | `storage/` only, through `storage/index.ts` (invs 7, 29–31) |
| viewport | `viewport/` — NO unit tests by design except the pure helpers and perf/watertight guards |
| panels | `panels/` — one section per feature, each over a pure refusal module |


An index; the rules are in Invariants (`inv N`). The fully annotated tree as of
2026-10-07 is in `docs/history.md`. Where a file's own doc comment is the stated single
source of truth — `tapeHover`'s clearing enumeration, `tapeAxis`'s structural rule,
`TapeAxis`'s world-vs-board-local argument, `woodCut`'s seam argument, `App.tsx`'s
`pending` — **read it there.**

```
src/
├── units/            length.ts (Units; parseLength/formatLength(…, units)/canBeginLength; capture set {0-9 . -}; formatMm,
│                     formatLengthBare, formatSize, floorToTick, ceilToTick; inv 52), nominal.ts
│                     (NOMINAL_SECTIONS, nominalName — EXACT at 1e-9, either order —, stockLengthText: whole feet `8′`),
│                     quantity.ts (board/square feet, two decimals fixed; money: formatMoney(amount, currency = 'USD') (fu 270: en-US grouping always, the currency's own decimals, a malformed code prints dollars, never throws), currencySymbol (the price fields' labels), isCurrencyCode; weight and density text: formatWeight, formatDensity, densityText, parseDensity, densityLimitText — weight, inv 63; a hardware type's weight EACH, fu 522: massEachText (oz under 1 lb / g under 1 kg; the ROUNDED value decides the unit; a would-be 0 reads `under 0.1 oz` / `under 0.1 g`, formatWeight's rule), parseMassEach (oz, lb, g, kg; a bare number oz / g; refused ≤ 0 or over 100 lb), massEachLimitText)
├── document/
│   ├── types.ts          Board, Cut, Shape, ShapedBoard, StoredBoard, Instance, Definition,
│   │                     SloydDocument, FlatDocument, MATERIALS, sheet stock, HoleRow (`Board.holes`, `Shape.holes`);
│   │                     Dovetail (`Board.dovetails?`, schema 26, inv 62; `lap?` after `outside`, schema 27, half-blind only, on both entries;
│   │                     `lip?`, `lipEdges?` (schema 34, lipped: `lip` on both entries, `lipEdges` on the pins entry only);
│   │                     `plainMin?`, `plainMax?` (schema 35, an uneven corner's TALLER part only, each only when > 1e-9))
│   ├── document.ts       create/validate/migrate (inv 11); takeId (inv 33); trueTurnsToV8 /
│   │                     validateJointHardware (fu 1032: the remembered joint-hardware validator; entries keyed by marker, `sloyd.jointHardware.v1`), validateHardwareLibrary (fu 405: the library's validator; shares `validateHardwareTypes`' field checks through `hardwareFields`; drops any entry carrying `biscuit`, `domino`, `dowel` or `cam`; a duplicate name is renamed by `dedupeNames`, as in a document, never dropped); validateBandLibrary (fu 399: the band library's validator; shares `validateBandTypes`' field rules through `bandFields`, key order kept; drops the built-in `band-iron-on`, an unknown kind, and a solid whose wood is neither a built-in solid nor an `m-s-` id, never giving it pine);
│   │                     mirrorCutAlong (inv 44); validateGuides, validateShapes; the curve validator holds an arc within 4 ulps
│   │                     of its coordinates past the half-circle bound TO the bound (fu 416), drops one further past;
│   │                     schema 21 keeps `mirrored` on a SHAPED part only when literally true (mirrorFreeIdentity.test.ts pins a
│   │                     flag-free document byte for byte); CURRENT_VERSION (44; the step table is docs/versioning.md) and validateDovetails (dovetails, inv 62: a malformed entry
│   │                     dropped, the part kept; a faulted one kept; ids per board; document.v26.test.ts; v27: a present `lap` not
│   │                     finite and > 0 drops the entry, a valid one copied on either role, no key when absent; document.v27.test.ts; v35 (uneven
│   │                     corners): a present `plainMin`/`plainMax` not finite and > 1e-9 drops the ENTRY, a valid one copied after
│   │                     `lipEdges`, no key when absent; document.v35.test.ts)
│   ├── vec.ts            THE 3-vector helpers (dot, sub, add, cross, scale, len; cleanup round): the private copies' exact
│   │                     expressions, `-0` kept (vec.test.ts pins it); hulls.ts' `unit`/`at` normalise `-0` and stay there
│   ├── tolerance.ts      THE shared `EPS` (1e-9) of the modules that declared it with no reasoning of their own; a module
│   │                     whose tolerance has its own reason keeps its constant; units/ keeps its own (imports nothing)
│   ├── textCase.ts       `cap`, the one first-letter capitaliser ('' stays '')
│   ├── ids.ts            nextId, the one id minter
│   ├── finite.ts         allFinite, the whole-document finite walk store.ts' edit() refuses on (code review R4; 0.33 ms at 700
│   │                     parts); finite.test.ts. The store's no-op and loader contracts: store.noop.test.ts (R3), store.loader.test.ts (R4),
│   │                     loaderRules.test.ts (L8 and R4 (C): what the loader keeps, drops or refuses), treeEdit.noop.test.ts (R3)
│   │                     The planners over links, copies and placements: miterPlanners.links.test.ts and slotOrder.test.ts (R5a);
│   │                     store.plannerMatrix.test.ts (R5b, the never-throws matrix: every non-miter planner's store action over
│   │                     fourteen fixtures placed nine ways), store.apronTurned.test.ts (R5b, Fit the apron in either direction) and
│   │                     store.cornerMatrix.test.ts (R11: box joints and dovetails, every variant, 11 fixtures × 11 arrangements, the live
│   │                     no-`[]`/no-`undefined` key rule and "again gives the same wood")
│   ├── names.ts          uniqueName / dedupeNames among siblings (inv 8); derivedName,
│   │                     the derived-PROJECT name ("— refined 2", fu 237)
│   ├── geometry.ts       axisFrame, the ONE turn table, and its crossings (inv 44);
│   │                     boardExtents/boardCenter/reorientedPosition (inv 2), boardsBounds (the PRE-lean box: read through
│   │                     worldBounds.ts)
│   │                     THIN_PANEL (1/2": the face-against-edge panel limit; moved here from generate/joints/sites.ts by butt biscuits, which re-exports it, so
│   │                     Biscuit the joints' edge ↔ broad-face rule and joinery's back-and-bottom rule read ONE constant)
│   ├── glueStrips.ts     the ONE home of an edge glue-up's strip geometry (fu 556, stored glue-up spec §2): glueStrips(part, n, allow)
│   │                     (N equal strips across the grain footprint, `h/N + glueWidth` × `w + glueLength`, the CORE part's), glueUpStrips (a
│   │                     stored count where it applies: solid, long grain), stockFace (the bought face area), GLUE_MAX_STRIPS, GLUE_TAG. Read
│   │                     by gluePlan (derived), the cut list (setup line, row key, stock), Buying (stored strips, board-foot nets) and GlueUp.tsx.
│   │                     Imports no `units` (no string a person reads).
│   ├── glueSeams.ts      the ONE home of a stored glue-up's seams (fu 562, glue seams spec §5): glueSeams(part, bandTypes), part-local
│   │                     [Point, Point] segments: N − 1 planes across the grain dividing the CORE equally, each sliced by section.ts'
│   │                     sliceOutline and clipped to the core along the grain; cached by sliceGeometryKey, N and the core (never position).
│   │                     seamAcross(part): the axis the seams divide (the one table; read by capSnaps.ts' seam points, fu 1075).
│   │                     bandGlueLines(part, bandTypes) (fu 1098 (b)): THE DRAWN band glue lines: banding.ts' glueLines decides, each run
│   │                     line is the seam plane sliced the same way within the decided run (never across air, inv 16); read by drawing.ts
│   │                     and BoardMesh, never glueLines; cached by sliceGeometryKey and the decision.
│   ├── offAxisText.ts    a "leans" refusal in the words for a level part at an angle in plan (fu 475, spec D10); the ONE home
│   ├── lean.ts           the ONE home of the lean math (splayed legs §3.3): slopes ↔ degrees, resultant, sightline;
│   │                     leanMap (rotation about the top-face centre; apply/applyDir/inverse/inverseDir on WORLD points of the
│   │                     pre-lean placement; null for no or zero lean), worldSlopes, turnedLean (fu 1120 (c): a Turn keeping the WORLD lean,
│   │                     the face swapped on a quarter turn of a twisted lean; written by `updateBoards`), chooseFace, seamFree, leanFlip (mirrors),
│   │                     leans (the cheap predicate), pivotKeptPosition (a resize keeps the pivot), withinBound (inv 57); square-set legs (schema 25,
│   │                     inv 59): leanMap is m = T for a square-set lean (`square: true`), T · Ry(τ) otherwise; leanTwist (the τ a TURNED
│   │                     lean would apply, through twistOf: the store's Set gate); leanFlip keeps `square`
│   ├── holeRebase.ts     rebaseHoles (joinery's resize re-anchor, moved from generate/joints/recipes.ts; stretchPart calls it one row at a time, inv 64) and levelEndHoles
│   │                     (Level the ends' end-face rule: rows follow the wood, a tilted row's mouth slides along its bit;
│   │                     angled holes §7), storableRow (the loader's keep test for a re-anchored row); mortises the same way (apron tenons
│   │                     spec §6, inv 57): rebaseMortises (no production caller yet), levelEndMortises, storableMortise
│   ├── legSockets.ts     Bore leg sockets (angled holes §5), the ONE decider, pure: legsUnder(world, seat) (leaning parts whose Fu 1099 (b): `fitTop` (Fit seat) carries the old top tenon's wedge group onto the re-fitted tenon (judged by `tenonFaults`). Fu 1125, fu 1126: `movesRefusal(doc, moves)`, the ONE decider refusing a LINKED seated leg's move whose re-fit (`fitTop`, against the seat at its new place, while the leg still stands under it) some copy would not store alike (`copyFit`, `storedFit`, `sameStoredFit`: `fitLegs`' comparison; its words `fittedMoveLinked` in `tenonText.ts`); `heightRefusal(doc, ids, position)` its typed form; `placedMoves(before, after)` (the world parts an edit placed anew) its `moves`. Read by `updateBoards` (not in a gesture) and Properties' `PositionFields`, and by the store's `translateBoards` (the Move tool, `moveGroupTo`), `applyDeltas` (Align and spacing) outside a gesture, and by `stretchPlan` (Stretch, fu 1126 residue: its last refusal, so the preview shows it); pinned against the follow by `store.linkedMovesMatrix.test.ts`.
│   │                     level top is within TOUCH of a down face, overlap > REST_AREA — from checkTolerances.ts —, OR a TENONED leg:
│   │                     tenonInSeat — its top tenon's centre segment, shoulder centre → tip centre, in the seat's stock over a down face,
│   │                     the axis meeting that face inside its outline; the ONE predicate staleSocketOf shares, ruling T9a — and
│   │                     levelForLean, units-free: fu 463), partAxis (ANY part's world axis, min → max; WorldAxis), legAxis (partAxis
│   │                     pointing up, leaning parts only), boreEnds, boreAlongAxis (THE coaxial test, 1e-9: isSocketOf and the tenon
│   │                     joint's seatedIn each add their own rule on it), boreRow (THE bore core, stretchers §3.4: a world mouth
│   │                     and bit direction into a single-hole row — fromWorld of two points, flag-relative slopes, a zero slope
│   │                     omitted, `othersOf` layout, nearer end/side; the tilt bound the caller's), socketRow (a seat's THROUGH row
│   │                     on the leg's axis, entering from the top, through boreRow; pinned by literal), rungEntryOf (a leg's LONG
│   │                     face whose leaned outward normal is nearest the direction toward the other leg, first in axisFrame order on
│   │                     a tie), faceCrossing (THE line-meets-a-face test: the t, or null when parallel or off the face, 1e-9),
│   │                     orphanSockets (fu 456 (2): a leg moved past its top — the line test misses its socket — paired ONE TO ONE with
│   │                     the socket-shaped tilted row along its axis; ambiguity pairs nothing; read by the Holes note AND copyPlan),
│   │                     deadSockets (fu 1121: the socket-shaped rows dead in EVERY copy of the seat's storage: no leaning part seated
│   │                     along it, no leg under the copy waiting to re-bore into it, and no UNSOCKETED leaning part parallel to it with its
│   │                     axis meeting the copy's underside (a raised seat); read by the Holes row note SOCKET_DEAD and by boreLegSockets'
│   │                     note socketsDeadNote; deletes nothing),
│   │                     rungSocketRow (a rung's BLIND row along its world axis, the depth to the tip rounded UP to the step, or a TYPED depth exact (fu 479; throws if the tip would pass it);
│   │                     socketTooSteep past the bound; throws for a line off the face or a tip short of the mouth, ruling T1a), dowelLegRow (a dowel's
│   │                     BLIND row along its world line, depth EXACT, aprons inv 66; rungSocketRow and it share lineEntry, the ONE entry and mouth), isSocketOf (a through bore from the top, 1e-9) / staleSocketOf (tilted, through, from the top;
│   │                     the axis line through a leg top in the TOUCH band; none for a matched leg), boredDiameter (the found legs' sockets'
│   │                     shared diameter, else null: the Holes section's Socket diameter starts at it, fu 453), socketPlan (fu 436 + 448: `follow`, leg id → row id paired BEFORE the edit, re-bores each named leg into its own row, never adds one — `followPlan`, which since fu 1117 judges every re-bore where the other followed rows will be and drops one faulting re-bore at a time, `socketed` in `legsUnder` order; `tenonLegs` with it re-fits only a top tenon `fittedTop` reports FITTED before the edit; every copy plans its own legs;
│   │                     a matched socket of another diameter re-bored in place, fu 453; lowered
│   │                     STORED row sets compared as a multiset, flag-free, 1e-9; a faulted socket left out as `note`); its five sentences, verbatim;
│   │                     round tenons §6: socketPlan's `tenonLegs` → `legs` (world patches, one per storage target), fitTop (levelPlan with
│   │                     `topAt` the seat's top, the shoulder clearing the underside, the length rounded UP to tenonStep), legTenonPlan
│   │                     (fitTop judged by tenonFaults), fitLegs (every storage group judged against its own seat; socketsDisagree;
│   │                     Level the ends' refusal refuses all; a faulted fit named in `note`), changesNothing (inv 4)
│   │                     fu 449 (schema 70): a REAMED socket enters from the seat's UNDERSIDE (`entryOf(seat, true)`, `rowEntry` decides a row's entry by its taper), `socketRow(…, taper)`, `boredTaper` (the form's start, `boredDiameter`'s rule), the tenon's shoulder fitted on the cone and rounded to 1/64" (metric 0.5 mm, `shoulderStep`); `copyPlan`/`followPlan` re-bore an angle mismatch in place (id kept)
│   ├── roundStock.ts     round (turned) stock (fu 477, inv 53), pure, no → units: roundOf (THE recogniser, on a geometry view), roundStock (a
│   │                     stored part's diameter or null), turnedRound / squaredAgain, resizedSection (another diameter about the world centre line),
│   │                     roundRefusal (the profile, hole or mortise fault an edit would ADD)
│   ├── roundStockFixtures.ts TEST-ONLY: clearance (a rung's shoulder against its legs' own wood)
│   ├── roundStockText.ts its copy (→ units: `roundLine`), Add stretcher's `Rung` select words
│   ├── stretchers.ts     Add stretcher and Fit the stretcher again (splayed legs chunk 3, inv 60), the ONE planner, pure, no → units; fu 478: shoulders cut to the legs (`fitted`, `faceGradient`, `slopesOn`, `isFitted`); fu 477: a round rung (`Section.round`); fu 1099 (a): Fit again REAMS a tapered rung tenon's socket (`socketFor`'s `ream`: the tenon's angle, its mouth the tenon's diameter where the axis crosses it, `shoulderStep`-rounded), and `usedRow` takes a row of the tenon's OWN kind first (straight of its diameter / reamed at its angle; fu 449's rule kept), else the other kind, so a typed, changed or cleared taper re-bores the stale socket in place; stretcherOverlapNotes (fu 1004 (e): Add's overlap notes through addedOverlaps); fu 476 (H stretchers): railsPair (the Properties gate), railLine and lineBetween (THE line dispatch: two rails → railLine, else rungLine), legsStretcherOf (the upright-first finder) then railsStretcherOf/railAt (a middle rung, one kind or the other), shoulderSpan
│   │                     edge (a TYPE-only `Units`; its sentences come from stretcherText.ts and carry no length): rungLine (the legs' axis points at y = h, exactly one of X/Z apart by > 1e-6,
│   │                     made exactly axis-aligned; out of reach / not square), shoulderStation (the four corner lines' exits from
│   │                     the leaned bodies — bodySpans, THE line-vs-body clip, cornerExits —, the largest), gapOf (the shoulder gap,
│   │                     ruling P1), fitOn (L and S floored to the grid, the slack split, the tips; a TYPED depth's claim, `mouthAt`, fu 479; the entry-face pre-check
│   │                     onEntryFace, ruling T1a), stretcherPlan (every refusal in order, the rung as a WORLD part, `container`,
│   │                     `legs` one per storage target, `notes`, `gap`; reuse by seatedIn unless another part's tenon holds the row —
│   │                     holderOf, THE held test, shared with usedRow; ruling TFa —, holeFaults on a trial document),
│   │                     defaultHeight (a third of the lower axisTop, snapped, stepped 1-1/2" / 40 mm past a `meets-hole` or a taken row, ≤ 20
│   │                     steps), axisTop, rungSize / rungTenon and RUNG_SIZE / RUNG_TENON / RUNG_STAGGER (the defaults),
│   │                     rungLegAt (THE finder: the first UPRIGHT part in world order a tenon's centre segment meets by > TOUCH),
│   │                     stretcherOf (an unleaned, level rung whose two tenons find two different legs; `seated`, `height`, `gap`;
│   │                     legs in tenon order), refitPlan (the closure — every stretcher using a row a member uses, one per stored
│   │                     rung, rulings T3d/T3e — and every SHAPE-MATE of a member, fu 479 —, each re-planned at its own height; rows moved in place, ids kept; usedRow's stale
│   │                     rule: the nearest blind bore of the diameter not holding another part's seated tenon; throws for a
│   │                     non-stretcher); exported for aprons (inv 60): rungLine's `notSquare` and legRefusal's `mirrored` sentence parameters,
│   │                     bodySpans, floorToGrid, holesKey, rowsAgree, legsByTarget (THE per-storage-target grouping of a plan's `legs`; `mortises` carried only for a target whose mortises the plan wrote);
│   │                     the typed depth (fu 479): stretcherEnds (per seated end: the leg, the typed depth or the one the rung shows, `typed`),
│   │                     withTenonDepth (the same object when unchanged), STRETCHER_MIN_DEPTH (the floor, TOUCH + the largest half step); stretchers.test.ts, store.stretcherDepth.test.ts
│   ├── stretcherText.ts  THE stretchers words (→ units: it produces strings), verbatim: the refusals (stretcherTurnedLeg,
│   │                     STRETCHER_SIZE_POSITIVE, STRETCHER_NOT_SQUARE, stretcherOutOfReach, STRETCHER_CONTAINERS, stretcherMirrored,
│   │                     stretcherSocketFaulted, stretcherTaken, stretcherDifferentSocket, stretcherClosureDisagrees, stretcherTurned, stretcherAmbiguous), stretcherLinkNote,
│   │                     stretcherReadout / stretcherStale (the rung's readout, formatLength with the document's units; the gap rounded UP,
│   │                     ceilToTick, under "up to"), the
│   │                     section's heading, fields and buttons; the typed depth's (fu 479): stretcherDepthLabel, STRETCHER_TO_AXIS,
│   │                     stretcherToAxisLabel, stretcherTooDeep, stretcherTooShallow; STRETCHER_NOT_A_STRETCHER (internal, ruling T4b)
│   ├── aprons.ts         Add apron and Fit the apron again (fu 480, inv 66; the LOOSE joint, fu 674: `loosePlan` frames the apron and joins both contacts through `looseTenonPlan`, all or nothing, and on LINKED legs (fu 931) plans them standing alone, writes a union into the Shape (exact matches reused) and searches the typed half-depth shallower when the union faults; in an assembly placed more than once (fu 931, copies) the apron goes into the assembly, built at its world placement and added through `insertAtWorld`; `apronOf`'s `'loose'` kind reads pairs from `looseTenonJoints` and throws without `doc`; Fit's `usedLooseMortise` / `movedLegMortise` keep the apron's mortises and move the leg's in place, the recogniser asserted; `TenonKeep.depths: number | 'through'` keeps a through mortise's kind and a tenon's kerfs, through-tenons chunk 1; `TenonApronOptions.haunched` gives each tenon a world-UP haunch (inset 0, a third of the length) and each mortise the step via `mortiseFor`'s `haunch`, Fit again re-steps a kept haunch or refuses with `apronHaunchUnkept` / `apronHaunchAngle`, haunched tenons chunk 2; `haunchStrip` reads a stored haunched tenon as `mortiseFor` takes it: `dir` world up or down along the apron's vertical width edge toward `haunchFrom`'s side, `width` from the section's edge out to `haunchInset` from the part's face there, `depth` the haunch's length plus the clearance; fu 676: Add's typed `setBack` on all three joints becomes the frame's offset only through `addFrame`/`setBackOffset`, inward toward `outsideSign`'s middle, refusing on a lone pair with no middle, and in its own words (`APRON_SET_BACK_OFF_LEGS`) when only the set-back frame refuses; fu 1009: the panel's three defaults (`defaultLegDepth`, `defaultTenonLength`, `defaultTenonOffset`) judge `addFrame`'s frame too, and the two depth defaults set their symmetric neighbour back through `setBackAt`, the ONE set-back→offset home (`setBackOffset` reads it); fu 708: `TenonApronOptions.shoulders`, read only through `shouldersOf`; fu 696: a later stagger shift's refusal tries the next shift; fu 755: `TenonApronOptions.through` plans each end's mortise through and its tenon the leg's `mortiseDepth` (flush; a tilting or twisting mortise refuses, `apronThroughLeaning`; legs sharing one Shape whose two new through mortises meet refuse, `apronThroughShared`, on the final lists), `wedged` (only with it) adds `APRON_WEDGES` kerfs at `wedgeDefaults` (THE kerf defaults, the Tenons section imports them), `FoundTenonApron.through`/`wedged` end by end; fu 719: `apronRefitPlan` wraps one attempt, `refitAt`, and on a tenoned member's `meets` refusal searches every member's blind tenons shorter, the plan's `shortened` read by the store's `fitApron` (`{ shortened }`) and the panel's `apronTenonsShortened` note), the ONE planner, no → units edge (a TYPE-only `Units`;
│   │                     at an angle in plan since fu 679: the `Run` helpers, `apronLine`, `thirdLegFrame`; diagonalAprons.test.ts;
│   │                     its sentences come from apronText.ts); deterministic apart from the ids it mints (nextId): apronFrame (the run through
│   │                     rungLine at y_m, each end cut ON the leg's entry face plane taken into the apron's frame — a single-slope end miter, `across`
│   │                     when the leg cants across it, none on a square end —, the long-point length EXACT; out of reach / not square / out of reach
│   │                     on the face or past a leg angle cut / end too steep), the APRON_* defaults and apronWidth/Thickness/Dowel/Depth, apronPlan
│   │                     (every refusal in order; the stagger shifts; reuse by isDowelPair unless another part holds the row — apronTaken —, a coaxial
│   │                     overlap refused as different holes, holeFaults on a trial document, then the apron's own rows, ruling C2; `keep` and
│   │                     `except` for Fit again; `legs` through legsByTarget, `notes`), defaultTop, defaultLegDepth (the same-depth trial from an
│   │                     adjacent face, ruling C1: 5/16" on the stool, 9 mm metric), apronOf (THE finder: an unleaned level on-edge part whose ends'
│   │                     dowel rows find two different upright legs, seated or by body reach, a dowelled one seated only when cut as framed, `cutAsFramed`, its world wood against `apronFrame`'s, never stored flags, fu 705; the dowel fields, top, offset and stagger read back), apronOverlapNotes (fu 704: Add's overlap notes through designCheck.ts' addedOverlaps, `apronOverlapNote`),
│   │                     apronRefitPlan (the closure, one member per stored apron, each through apronPlan with `keep` and `except`; rows moved in
│   │                     place, ids kept; throws for a non-apron). The TENON branch (apron tenons spec §4.1, §4.2; `joint: 'tenons'`,
│   │                     TenonApronOptions; `joint` absent is dowels): apronFrame called UNCHANGED, then the stock grown by both tenons and its
│   │                     min corner moved back by one along the run (the end miters unchanged: their points are depths from their own end, so
│   │                     the tip moves out with the stock and the shoulder lands on the leg face); a RectTenon per end (width less both shoulders
│   │                     from the world-low side, thickness from the OUTSIDE face, outsideSign: away from the middle of the container's
│   │                     uprights, tie −Z along X / +X along Z); mortiseFor (the world prism into the leg's frame through boreRow, the ONE bore
│   │                     core, its twist solved through mortiseFrame's own e0/e1/σ; null past the tilt bound); mortiseNullCause (fu 763: why mortiseFor
│   │                     was null, `'haunch'` or `'tilt'`, the ONE reading for Add apron / Fit's `apronHaunchAngle` and Mortise to fit's `mortiseFitHaunchAcross`); reuse of a leg mortise the planned
│   │                     tenon would be SEATED in (seatedInMortise, inv 67 — never exact equality, Amended (build) AT-SD3) unless another part's tenon
│   │                     is seated in it — apronTaken —, one meeting a same-face mortise refused as a different mortise (metMortise: taken,
│   │                     or apronLinkedOutsides, when a tenon is seated in it through any user of its Shape; AT-SD10), mortiseFaults on a
│   │                     trial document, then rectTenonFaults; the APRON_TOP/BOTTOM_SHOULDER, APRON_TENON_OFFSET (mortiseClearance now in mortises.ts) and
│   │                     APRON_TENON_LENGTH_CAP constants, defaultTenon, defaultTenonLength (the same-length trial from an adjacent face, that
│   │                     apron's offset toward ITS outside: 1/2" on the stool at 1/8"), defaultTenonOffset (0 when linkedOutsideClash, THE
│   │                     linked-outsides decider, fires; Add's typed offset above 0 then refuses apronLinkedOutsides; AT-SD10); TenonKeep (Fit: the found offset, the STORED tenons, each
│   │                     end's depth; `name` for the refusals, the dowels' `keep` too). The finder's tenon branch: FoundApron is a union by `joint`
│   │                     (FoundDowelApron | FoundTenonApron: tenons, tenonOffset, side, per-end clearance); endKind (both ends one kind, mixed
│   │                     ends a plain part), tenonLegAtEnd (seated, else the tenon's axis from the shoulder centre into an upright with a mortise,
│   │                     the reach its deepest mortise), usedMortise (seated, else the free mortise of the tenon's section, either pairing, facing
│   │                     within 45°, nearest shoulder centre ↔ mouth centre; a tie `{ tied }`), apronOffset (shared by both branches).
│   │                     apronRefitPlan's closure joins on rows OR mortises (`holesKey#m:id`: one kind per closure); used mortises moved in place
│   │                     (ids kept; mortisesAgree, MORTISE_FIELDS at 1e-9), a tenon with no mortise gets one appended, tenons never patched; the
│   │                     `disagree` helper (linked: apronLinkedDisagree when the lowered patches differ, apronLinkedTenons when the shared tenon's
│   │                     offset sides differ; else apronClosureDisagrees); backstops mortiseFaults / rectTenonFaults; aprons.test.ts
│   ├── apronLooseFixture.ts TEST-ONLY (never import it from a module): loose aprons on the plain table (fu 674): `LOOSE_TABLE`, `addLooseApron`, `turnedLinkedTableDocument`, `handLooseTableDocument`, `quarterTurnedLinkedTableDocument`, `pairLinkedTableDocument`, `placedTwiceTableDocument` (fu 931; turn, mirror and link of the second placement since fu 931's copies), `placedOnceTableDocument` (an assembly off the origin)
│   ├── apronTenonsFixture.ts TEST-ONLY (never import it from a module): the square stool with four tenoned aprons at the defaults
│   │                     (tenonStoolDocument; STOOL_TENONS; applyApronPlan, the store's write; addTenonApron; pairNamed)
│   ├── apronText.ts      THE aprons words (→ units: it produces strings), verbatim (loose aprons, fu 674/931: `APRON_JOINTS.loose`, the readout's loose clauses, `apronLooseNoJoint`, `apronLooseSkipped` (`apronLooseLinked` removed with fu 931's copies, 2026-12-07), `apronLooseUnpaired`, `apronLooseDifferentMortise`, `apronLooseInUse`, `apronLooseLinkedMeet`, copy reviewed fu 930/933; haunched tenons chunk 2: `haunched` in `APRON_FIELDS`, `apronHaunchUnkept`, `apronHaunchAngle`, `apronTenonWords('haunch')`; fu 755: `through`/`wedged` in `APRON_FIELDS`, `apronThroughLeaning`, `apronThroughShared`, the readout's `through tenons`, `, wedged`, `, one end through`/`, one end wedged`): the refusals (APRON_SIZE_POSITIVE, APRON_NOT_SQUARE,
│   │                     apronMirrored, APRON_TOO_FEW, apronLegBoreFaulted, apronBoreFaulted, apronTooSteep, apronEndTooSteep, apronTaken, apronDifferentHoles, apronClosureDisagrees,
│   │                     apronTurned, apronAmbiguous; the tenon branch's APRON_TENON_SIZE_POSITIVE, APRON_TENON_OFFSET_RANGE, apronMortiseFaulted,
│   │                     apronMortiseTooSteep, apronTenonFaulted, apronDifferentMortise with apronMortiseWords / apronTenonWords), apronLinkNote,
│   │                     apronMortiseLinkNote, apronAmbiguousMortise, apronLinkedTenons (fit again, linked tenoned aprons), ApronSide / apronSide
│   │                     (+Z front, −Z back, +X right, −X left), apronReadout (takes the found apron: the dowel text, or `· tenons … offset … toward
│   │                     the <side>`) / apronStale, the section's heading, fields (Joint, Tenon, Offset, Tenon length) and APRON_JOINTS
│   │                     (`Dowels`, `Mortise and tenon`), buttons; the
│   │                     reused ones RE-EXPORTED, never copied (apronOutOfReach, APRON_CONTAINERS, apronTurnedLeg from stretcherText.ts);
│   │                     the dowel diameter through holeLengthText
│   ├── dowelJoints.ts    THE dowel joint (aprons spec §5.1, invs 38, 39, 66), in the WORLD: dowelRow (single, blind, headless, in no cam
│   │                     (fu 677/678: `dowelPairings`, every pairing with ONE or more pairs by the same walk, what Hardware counts and the Plans key
│   │                     names; `dowelJoints` is it filtered to two or more, byte for byte as before)
│   │                     pair), dowelMouth (the world mouth — on the cut plane for an entering bore, cutMouthT — and unit bit), isDowelPair (two
│   │                     parts, one diameter, boreAlongAxis, facing, mouths within TOUCH), dowelJoints (every pair of parts with TWO or more pairs,
│   │                     world order, each row used once, first match wins; only parts whose partBounds come within TOUCH); dowelJoints.test.ts
│   ├── boxJoints.ts      Box joints (dovetails chunk 1, inv 61), THE layout, THE recogniser and THE planner, pure, no → units edge (a TYPE-only
│   │                     `Units`): fingerLayout (equal fingers `w`, ONE odd finger `odd`, a sliver under w/4 merged; null when N < 4, fu 489),
│   │                     segment (direct from the start edge, the odd one at `oddEnd`, never a running sum), notchCuts (full-thickness
│   │                     notches, `along` asserted), relaidFingerCuts (fu 547 residue: a set re-laid over a stretched J length, the stretch's ONE
│   │                     layout use, ids from the stored J min), fingerSets / fingerSetAt (SHAPE only; FingerSet nests `layout`, reports `fingerAtMin`
│   │                     and `oddEnd`, part-local), fingerAtMaxOf (re-exported from the leaf
│   │                     `fingerParity.ts`, the even-N parity, which `boxJointText.ts` imports too: no cycle),
│   │                     defaultFingerWidth, boxJointPlan (every refusal in order, corners found by touching ends AND overlapping J
│   │                     spans, the parts as WORLD parts, link post-condition) and applyBoxJoints (writeBackParts, keepWorld); fingerJointZones (joints on featured
│   │                     parts: one JointZone per set over the WHOLE J, `span` dropped, no slab; a TYPE-only import of jointClear.ts); fingerCutInZone (the
│   │                     store's finger-cut judgement, its ONE home: cornerPlan.ts' meetsRegion over each set's whole-J zone, a set's own cutIds and
│   │                     cutRunsThrough exempt; read by store.ts' cutZoneRefusal); boxJoints.test.ts.
│   │                     Since dovetails: the box-joint KIND (`JointKind`) of cornerPlan.ts's shared planner (the corner finding, run-out,
│   │                     region refusals and linked-Shape planning moved there unchanged); since fu 503 (mixed corner joints) featureOf no longer
│   │                     refuses a dovetailed part: the kind's endRefusal refuses an END holding a dovetail (R1) and a part whose dovetail
│   │                     carriesJLips (R4), its crossDimRefusal one dovetailed on another dimension (R2), its crossJoints a part's dovetails (the move-out's D4.3), all read from the leaf dovetailModel.ts; fingerSetZone (a set's part-local zone: the drawing's box-joint tag, joint callouts)
│   │                     Uneven corners (inv 61's Uneven clause): the kind's `unevenCorners`; planCorner's `H` from the shared span, an EVEN count
│   │                     refused (boxOddCount, oddFingerWidth: the nearest grid width below the typed one giving an odd count, to 1/4"/6 mm), Hi
│   │                     notched at both span edges (`fingerAtMin` false), Swap set aside (`swapKept`); FingerCornerPlan's `hi`, `base`, `baseAtMax`;
│   │                     notchCuts' `base` (Hi's offsets; 0 byte for byte); fingerSetAt's PASS 2 (readSegments is pass 1 unchanged; pass 2 peels every
│   │                     wood end segment, a notch at both ends of what is left) and FingerSet.span (pass 2 only); fingerSetZone narrows J to the span;
│   │                     boxJoints.uneven.test.ts (the 128-case family)
│   │                     BUTT BISCUITS (inv 70): the kind's endRefusal (faceSlotEndRefusal('box joints')); boxJointPlan confirms every face slot on the TRIAL
│   │                     parts right after planCorners (biscuitSlotFaults' faceSlotJointRefusal, an ADDED fault refuses before edit(), BB-R24);
│   │                     dovetails.faceBiscuits.test.ts covers both planners
│   │                     PLANS ROUND (inv 61, fu 869, 891): peeledSetAt (a part's second reading, PR-1) and fingerCorners (THE corner pairing over
│   │                     world parts, PR-2: FingerCorner / FingerCorner.key; leaning parts never pair; each end flush with the partner's FAR face,
│   │                     flushWithFar, now cornerPlan.ts', over CornerEnd.at/far); boxJoints.corners.test.ts (the pairing, touching drawers)
│   │                     MISFITS (inv 61, fu 980): boxJointMisfits (THE misfit decider, WORLD parts: cornerCandidate + cornerReadings(…, false),
│   │                     the pairing's reading choice with confirms' depth clauses dropped; restoredFingerCorner, the past-partner retry;
│   │                     touchingNeighbours; never fingerCorners) and BoxJointMisfit (`width`: the set's finger width, fu 987); boxJointMisfits.test.ts (the measured table, the retry, perf);
│   │                     ORPHANS (fu 979): boxJointOrphans (THE orphan decider, over cornerPlan.ts' meetsEnd) and BoxJointOrphan; orphanedJoints.test.ts
│   ├── boxJointsUnevenFixtures.ts TEST-ONLY (never import it from a module): the uneven-corners box-joint oracle (plannedWidths,
│   │                     plannedNotches, branchOf, rebuilt; built from the inputs), shared by boxJoints.uneven.test.ts and boxJoints.test.ts
│   ├── fingerCornerKeys.ts The Plans sheet's and cut list's PRINTED box-joint set (uneven corners PR-4, fu 869; inv 61): planFingerSets (the lookup
│   │                     FingerSetOf: a stored part's paired end prints `fingerCorners`' set only when every world copy pairs there to the same
│   │                     reading, frame-free; answered on the ASKING board, R8) and printedFingerSets (the cut list's and diagrams'; null where
│   │                     the end prints its own reading); a reader of the pairing, never a second one; fingerCornerKeys.test.ts
│   │                     Its readers: cutlist.ts setupLines and diagram.ts buildDiagrams (`printed`, a mixed row keeps today's line;
│   │                     cutlist.boxJoints.test.ts), drawing.ts' tag zones (`fingerSetOf`), featureKeys.ts (a paired end's `corner` key, JC-1),
│   │                     panels/planKeys.ts (`instancesOf`: one tag per corner, `(N×)` counts corners, by the corner never by distance, R12;
│   │                     the far corners' view, R11), panels/PlanFigure.tsx and PlansSheet.tsx (planFingerSets per piece and per definition;
│   │                     the trio drawn once, PlansSheetSingleDraw.test.tsx). PlansSheet's `Saved views` box (fu 541): off by default, the capture loop once on check,
│   │                     one captioned `<img>` per view after the exploded view, object URLs revoked on uncheck and unmount (PlansSheet.views.test.tsx). Dovetail socket snaps (fu 870): dovetails.snaps.test.ts
│   ├── boxPins.ts        Pinned box joints (fu 490, inv 61), THE one home of a box pin, no → units edge: boxPinSet (the part-local bore
│   │                     predicate), boxPinStock (holeFaults' off-flat with the set's own notches filled), pinOfZone (a pin is its set's
│   │                     joint: zoneHits, the corner planner, the store's holesZoneRefusal), boxPinnedCorners (the pairing; pegs.ts lists
│   │                     one peg per pinned corner), defaultPinDiameter, maxPinDiameter (whole grid steps: the printed bound is the
│   │                     accepted one), boxPinPlan/applyBoxPins (Pin the corners, via writeCorners). Cycles holeFaults → boxPins →
│   │                     holeFaults and boxPins ↔ cornerPlan are call-time only (no top-level reads); keep it so. boxPins.test.ts
│   ├── boxPinText.ts     THE pinned box joint words (→ units): the field, button, refusals and the success line
│   ├── fingerParity.ts   Box joints' even-N parity (fingerAtMaxOf), a leaf importing nothing, read by boxJoints.ts and boxJointText.ts
│   ├── boxJointText.ts   THE box joints words (→ units: it produces strings), verbatim: the refusals (boxCutInTheWay … boxLinkSplit; uneven corners: boxOddCount, boxOddCountAny), the
│   │                     success lines (boxJointedLines, boxLengthLine; uneven corners: boxSwapKept, boxPlainLine), fingerSetLine (the cut list's and the diagram's; a set with a `span` reads over it, "(plain wood beyond)", its edges "of the span"), the joinery
│   │                     reason (boxJointedLeftAlone), Refine's (boxJointsThroughJoints, boxJointJoinChanged), the section's words; since
│   │                     dovetails the shared corner sentences are cornerText.ts', re-exported here under their old names (BOX_NO_CORNER,
│   │                     boxIgnored, boxHeights, boxTwoCorners, boxContainers, boxLinkedMate, boxLengthLine), and BoxFeature gains `dovetails`;
│   │                     joints on featured parts: boxFeatureInTheWay (CLEAR_WORDS from cornerText.ts), BoxFeature narrowed to lean, round
│   │                     tenon, dovetails; the store's boxMoveClear and boxRemoveFirst; the kept-overlap note boxOverlapNote; fu 980: the misfit
│   │                     note boxJointMisfitNote (names its partner and the finger width to type, fu 987) and the cut-list warning boxJointMisfitWarning (joinNames from cornerText.ts); fu 979: boxJointOrphanNote, boxJointOrphanWarning
│   ├── cornerPlan.ts     THE corner planner (dovetails chunk 2, factored out of boxJoints.ts unchanged; invs 61, 62), pure, a TYPE-only `Units`
│   │                     (touchingNeighbours exported since fu 514: dovetailMisfits drops flush-neighbour candidates through it)
│   │                     (fu 660: `NotedZone`, `zoneHits` (THE zone reading: notClear's four kinds, hole rows, cuts) and `keptAt`; a kind's optional
│   │                     `storedZones` (dovetailNotedZones, fingerNotedZones) makes step 4 / 4b exempt a feature already in the STORED zone at that end)
│   │                     (fu 503: the optional `JointKind.crossDimRefusal`, step 3 after jointedDims' test: the OTHER kind on another dimension;
│   │                     the optional `JointKind.crossJoints`, the move-out's D4.3: a part moved whole carrying the other kind refuses)
│   │                     (fu 983: `engages`/`engagedCorner`, the misfit deciders' engagement filter; fu 979: `meetsEnd`, THE orphan meeting test)
│   │                     (fu 982: `restoredToward`, the misfit retries' twin, keeping its face toward the other part (fu 979 review); step 3b `moveOutPlan`:
│   │                     the optional `JointKind.restored` hook — both kinds implement it, their misfit retry — recognises a corner past a
│   │                     part thinned on the max side, the part moves out onto the ends; refusals disagree, closure, the kind's plain-stock rule, a hole reaching another part from or into ANY occurrence (`holeAgainst`, fu 989; an open notch's box stops at the part, `notchClipped`, fu 1098), a face biscuit joint the plan breaks (`lostJoint`, `biscuitJoints`, fu 989); and
│   │                     `moveOutContact` on the written plan, three contact states on `partBounds` for every occurrence; CornerCopy's optional
│   │                     `moveOut`, CornerPlan's `moved` lines; imports `partBounds`, a cycle already present through bodies.ts)
│   │                     (no → units edge: every sentence comes through the kind's CornerCopy): CornerEnd (`at`: where the end is judged on `k`, a stored lip backed off; `far`: the other part's outside face; fu 891) / Corner / EndOp, EndFlips
│   │                     (`dim`, `j`, `thickness`; flipsOf — `thickness` unreachable, no posture's mirrorDim is the thickness), CornerCopy,
│   │                     JointKind (featureOf, jointedDims — the dims of the kind's STORED joints, step 3's stored three-way refusal, fu 509 —,
│   │                     removeAt, planCorner, addAt, signature, and the optional hooks, none implemented by box joints:
│   │                     `inset` — half-blind: how far an end stops short of the other part's outside face —, and lipped fronts' `outset`
│   │                     (how far an end runs PAST it; step 4 builds `far = e.far + e.side·L`, `depth` unchanged, `EndOp.lip = L`), `storedLip`
│   │                     (the candidate test `reach` judges a lipped end `lip` back from its face), `agree` (once over every corner, end of
│   │                     step 3a), `storedJLips` (the heights test `heightOn`: each part's J span less its STORED J lips) and `jLips` (per
│   │                     corner in step 3a: a part's J move); CornerCopy's optional `lipsDisagree` (the J-move backstop); step 4b (`moveJ`:
│   │                     the J faces moved exactly through resizeEnd on J, `tryResize` shared with `moveEnd`; `jStrips`/`meetsRegion` (exported: boxJoints.ts' fingerCutInZone
│   │                     reads it): a cut or hole in a J strip refuses, no run-through exemption); `regionRun` (= depth + lip: the corner region's and
│   │                     cutInTheWay's run); `sigOf` appends the op's lip and the final J size, the Shape replays the J move through `flips.j`), RUN_RANK (Z, X,
│   │                     Y: who takes the leading role), planCorners' STEP 3a (every corner's insets, side 0 then 1, before any end moves;
│   │                     a string refuses) and step 4's inset EndOp (`far` moved `L` back into the other part, the size from that `far`,
│   │                     `depth − L`; an end with no inset takes the original expressions),
│   │                     corner finding (touching ends AND overlapping J spans; touchingNeighbours, fu 891: an end in two candidates keeps the
│   │                     ONE it is flush in (flushWithFar, THE predicate, exported to boxJoints.ts), one left in none refuses as twoCorners), the exact run-out (resizeEnd), the corner region,
│   │                     cutRunsThrough (THE "runs straight through the corner" predicate, also read by dovetails' zone check), linked-Shape
│   │                     planning (Shape-local signatures, sizes at 1e-9), planCorners and writeCorners (writeBackParts, keepWorld, the link
│   │                     post-condition); uneven corners (inv 62's Uneven clause): the optional `unevenCorners` capability, `Uneven` / `Corner.uneven`
│   │                     (world: `hi`, `shared`, `below`, `above`), step 3's contains/staggered test (CornerCopy's required `staggered`), unevenMargins
│   │                     (THE world→part-local margin mapping), CornerPlan.plain (CornerCopy's optional `plain`, one line per uneven corner), and
│   │                     `sigOf`'s toleranced tail carrying each end's Shape-local margins at 1e-9 (`TOLERANCED`); joints on featured parts:
│   │                     step 4 and 4b judge angle cuts, curves, profiles and bands AFTER each move, on a FRESH object (`{ ...clone }`: the
│   │                     clone moves in place and notClear's views are memoised per object), through jointClear.ts' `notClear` (a
│   │                     value import; the cycle through dovetails.ts is call-time only), each end's slab from the optional `JointKind.slab`
│   │                     (the PLAN's lap and outside face, `slabOn` its range), a J strip with the slab and dim/end of the end whose `jLips`
│   │                     gave the move; CornerCopy's required `featureInTheWay`; `featureOf` narrows to lean, round tenon, the other kind
│   │                     BUTT BISCUITS (inv 70, C10, BB-R23): JointKind.endRefusal?(b, d, end, name), optional — what END `end` of dimension `d` may not carry;
│   │                     step 4 asks it per end on the original part (after featureOf, before removeAt and the move), step 4b for every J face moveJ moves
│   │                     (as an end of the J dimension: lipped fronts). Dovetails and box joints pass biscuitText's faceSlotEndRefusal(joint); a kind without
│   │                     it is planned exactly as before. Code review R11 (A-1): after every move of a part, and on a Shape's own board after its
│   │                     replay, `storable` (holeRebase.ts' storableRow / storableMortise) refuses with holeInTheWay a row the move left with a
│   │                     negative station or inset (the loader would drop it)
│   ├── cornerText.ts     the corner planner's SHARED words (→ units: it produces strings), moved verbatim from boxJointText.ts: NO_CORNER,
│   │                     cornerIgnored, cornerHeights, cornerTwoCorners, cornerContainers, cornerLinkedMate, cornerLengthLine,
│   │                     cornerHeightLine (lipped fronts: the J move's note, `taller`/`shorter` when the joint line is upright, else
│   │                     `wider`/`narrower`; CornerCopy's optional `height(part, delta, units, upright)`); uneven corners: cornerStaggered,
│   │                     cornerPlainLine (`below`/`above` when J is world Y, else `on one side`); joints on featured parts: CLEAR_WORDS (a
│   │                     feature's words, jointClear.ts re-exports it; here, a leaf, so the kinds' text modules read it with no cycle)
│   │                     joinNames (fu 980: moved here unchanged from dovetailText.ts; the dovetail and box-joint misfit warnings' joiner)
│   │                     MOVE_OUT_COPY (fu 982 (a): `moved`, the success line; `disagree`, `closure`, `feature`, `contact`, the move-out
│   │                     refusals; both kinds' CornerCopy `moveOut`)
│   ├── dovetailModel.ts  the stored dovetail's model, a LEAF (types only; so dovetails.ts, boxJoints.ts and dovetailText.ts read it with no
│   │                     cycle): DOVETAIL_FIELDS (inv 40) / dovetailValues / sameDovetail / copyDovetail, byDovetailEnd (canonical order),
│   │                     dovetailsOf, hasDovetails, dovetailAt, withDovetails (an empty list REMOVES the key; `lap` in DOVETAIL_FIELDS,
│   │                     and dovetailValues OMITS an absent lap — a present one appends `|lap=<v>` — so through keys are unchanged; `lip` then
│   │                     `lipEdges` likewise, schema 34), and THE layout:
│   │                     dovetailLayout (bounds computed directly and layout-local, the last tail's far edge `H − p`) and jointLineOf; lipped
│   │                     fronts: carriesJLips (a pins entry with `lipEdges`, `lip` and `lap`), dovetailJLips (a part's `{ min, max }` J lips
│   │                     from its first stored entry carrying them) and THE J span, dovetailSpan(b, d) (`[lips.min, b[J] − lips.max]` only for
│   │                     an entry SHARING the part's J lips, else `[0, b[J]]`; every reader offsets the layout's bounds by its start; uneven corners,
│   │                     schema 35: an entry's `plainMin`/`plainMax` checked FIRST, `[plainMin ?? 0, b[J] − (plainMax ?? 0)]`; both in DOVETAIL_FIELDS,
│   │                     dovetailValues appending each only when present, after `lipEdges`) — the
│   │                     layout, jointLineOf, dovetailJLips and dovetailSpan re-exported from dovetails.ts, their documented home
│   ├── dovetails.ts      THE dovetail (schema 26, inv 62; half-blind's lap, 27), numbers only (a TYPE-only `Units`): dovetailMisfits
│   │                     (fu 514: THE misfit decider, world parts in, `DovetailMisfit[]` out; the planner's pairing with the kind, less
│   │                     touchingNeighbours, one restored-thickness retry, `pastPartner`; inv 62's misfit clause; its corner walk is the
│   │                     `storedCorners` (exported for `explode.ts`'s along-joints mode, fu 257), shared with dovetailPartners); fu 503 (mixed corner joints): the kind's endRefusal refuses an
│   │                     end holding a finger set (R1) and a J face a lipped corner moves on a part with one (R3), its crossDimRefusal a part
│   │                     box-jointed on another dimension (R2), its crossJoints a part's finger sets (the move-out's D4.3), and dovetailPlan's post-condition `partedBoxCorner` (fingerCorners before and
│   │                     after the written plan) refuses a plan that would part a box-joint corner; dovetailPartners (fu 504: the set Remove takes, the
│   │                     joint and every sharer's, to a fixed point; faulted partners followed); dovetailOrphans (fu 979: THE orphan decider,
│   │                     over meetsEnd) and DovetailOrphan; dovetailJointZones (joints on featured parts: one
│   │                     JointZone per dovetailZones region, the J strips the first carriesJLips entry's; a lapped pins entry's show-face slab;
│   │                     `slabOn` from jointClear.ts; the kind's `slab`, from `pinsOutside`, THE pins' outside-face derivation planCorner
│   │                     stores too), pinWidth (1/4", 6 mm), autoTailCount (1.5",
│   │                     38 mm), autoLap (half-blind: t/3 to 1/16" or 1 mm, at least 1/8" or 3 mm; branches on `units.display`),
│   │                     dovetailFaults (THE fault decider: count, slope, lap — a PINS entry's lap not strictly inside its thickness —,
│   │                     lip — lipped pins entries disagreeing, a span ≤ 1e-9, an alien dovetail beside J lips —, depth — on dovetailRun,
│   │                     two runs meeting folded in —, narrow at 1e-9 on the span, the pins' X = thickness − (lap ?? 0)); lipped fronts:
│   │                     autoLip (1/4", 6 mm), dovetailRun (THE run length, `depth` + a lipped pins entry's lip; private lipOf),
│   │                     dovetailJRabbetSource (the first BUILT entry carrying J lips, by `(dim, end)`), dovetailJStrips (THE J-strip
│   │                     arithmetic: rabbets, corners, zones, contacts, the drawing), LipEdgesOption, ABSENT_LIP_EDGES (`'ends'`: the
│   │                     planner's reading of an absent option; the store and select default `'ends-top'`),
│   │                     builtDovetails (THE "which build" list, memoised per board object, frozen), mirrorDovetails / lowerDovetails (inv
│   │                     44: flag flips), dovetailViewCurves (the waste as square-span view curves, ids `dovetail/<id>/<k>`; appended by
│   │                     profiles.ts' geometryBoard; a half-blind pins outline runs from the LAP PLANE to the inside face; a lipped pins entry's sockets
│   │                     behind the SHOULDER plane, `dovetail/<id>/rabbet` its end rabbet, `dovetail/<id>/rabbet-<min|max>` its J rabbets),
│   │                     dovetailCorners (every drawn socket corner, both faces, over the private socketOutlines the view curves share
│   │                     (fu 870, DC-1); a half-blind pin's wide ones on the lap plane; a lipped pin's at the shoulder and the baseline,
│   │                     plus the rabbets' drawn corners, none in air), dovetailZones (over dovetailZone, one entry's zone, `dovetailRun`
│   │                     back; a J-lipped part's J strips appended after; the drawing tags a BUILT dovetail's edges by it, joint callouts) / dovetailZoneRefusal
│   │                     / dovetailCutRefusal (spec §3.6: a cut or hole reaching a dovetailed end; a through groove exempt by
│   │                     cutRunsThrough), and the dovetail KIND of cornerPlan.ts: dovetailPlan (every refusal in order; Auto, re-plan G3,
│   │                     Swap; DovetailOptions `joint` 'keep' | 'through' | 'half-blind' | 'lipped', `lap`, `lip` and `lipEdges`, all optional;
│   │                     `corners[].lap`, `corners[].lip`) and
│   │                     applyDovetails (writeCorners); dovetailCornerStyle (exported, THE tails-side and lap decision — the re-plan's
│   │                     current tails part else RUN_RANK, then Swap; the kind by `joint`, under keep the PINS entry's lap; the lap typed,
│   │                     else kept when the pins part is unchanged, else autoLap; a lap outside the pin part refuses — read by the kind's
│   │                     `inset` and by planCorner, so both see one answer; planCorner's narrow probe carries the lap, addAt spreads it on
│   │                     both entries only when non-null, the signature appends it); lipped fronts: the style gains `lip` and `lipEdges` (the Swap
│   │                     refusal FIRST, the lip parse, the top-not-up refusal), the kind's `outset`, `storedLip`, `agree` (lipsAgree: disagree,
│   │                     then mixing), `storedJLips` (storedJLipsOf, worldJLips through endFacing) and `jLips` (jMoveOf); addAt writes `lip`
│   │                     and the Shape-local `lipEdges`; dovetails.test.ts, dovetailGeometry.test.ts, dovetailPlan.test.ts, document.v34.test.ts,
│   │                     dovetailLine.test.ts, dovetailLipped.viewing.test.ts; uneven corners (schema 35): the `plain` fault (after `lip`),
│   │                     mirrorOne's margin swap along J (one object with the `lipEdges` flip), dovetailTagZone (the drawing's TAG zone: J narrowed to
│   │                     the span only for an entry with margins; dovetailZone, the refusal zone, unchanged), the kind's `unevenCorners`, Auto's `H` from
│   │                     the shared span, the narrow trial and addAt carrying Hi's margins (Shape-local under `flips.j`), and the style's three uneven
│   │                     refusals (stored J lips, then a taller tails part on half-blind/lipped, then lipEdges on a taller front)
│   │                     BUTT BISCUITS (inv 70): the kind's endRefusal (faceSlotEndRefusal('dovetails'), the lipped front's moved J faces included);
│   │                     dovetailPlan confirms every face slot on the TRIAL parts after its own dovetail fault check (faceSlotJointRefusal, BB-R24). The import
│   │                     cycle dovetails → biscuitSlotFaults → miterSlotFaults → dovetails is call-time only (no top-level reads)
│   ├── dovetailText.ts   THE dovetail words (→ units: it produces strings), verbatim: dovetailMisfitNote and dovetailMisfitWarning (fu 979: dovetailOrphanNote, dovetailOrphanWarning)
│   │                     (fu 514; the warning's name joiner is private, pinned to panels' nameList by a test); the planner's refusals, the success lines
│   │                     (dovetailedLines, dovetailTailsOn), dovetailRemoveFirst / dovetailMoveClear (spec §3.6; since joints on featured parts
│   │                     dovetailRemoveFirst only for a lean or round tenon and dovetailMoveClear `… keep other features clear of the joint.`),
│   │                     dovetailFeatureInTheWay (joints on featured parts; DovetailFeature narrowed to lean, round tenon, box joints), the
│   │                     kept-overlap note dovetailOverlapNote, the joinery reason
│   │                     (dovetailedLeftAlone), Refine's (DOVETAIL_KEPT_WHY, dovetailJoinChanged, dovetailedAssemblyLinked,
│   │                     mixedAssemblyLinked), dovetailFaultText, the panel's words, dovetailLine (THE cut-list line; `Te` from the ONE
│   │                     layout; ONE template for both kinds: `Half-blind` head and the pins clause's lap when `lap` is present), slopeText,
│   │                     the bench drawings' words (BENCH_*, benchBaseline, benchEnd, benchLap); half-blind: dovetailTooThin, DOVETAIL_LAP_PARSE
│   │                     (the Lap field's parse error and the planner's answer to a lap ≤ 0), the Joint select's and Lap field's words,
│   │                     FAULT_REASONS.lap, dovetailedLines' half-blind forms (`units`/`lap` optional; a lap without units throws); lipped fronts:
│   │                     DOVETAIL_LIP_PARSE, dovetailLipsDisagree, dovetailSwapLip, dovetailTopNotUp, dovetailLipMixing, FAULT_REASONS.lip,
│   │                     lipWhere (the note's world `<where>`), DovetailedLayout's `lip`/`where`, the panel's DOVETAIL_JOINT_LIPPED,
│   │                     DOVETAIL_FIELD_LIP, DOVETAIL_FIELD_LIP_EDGES and DOVETAIL_LIP_EDGES_*, dovetailLine's lipped head and pins clause
│   │                     (`<edges>` only for an entry sharing the J lips, `Te` over the span); re-exports cornerText.ts' shared
│   │                     sentences; reads the layout from the leaf dovetailModel.ts, never dovetails.ts (whose copy table imports this);
│   │                     uneven corners: dovetailTailsTaller, dovetailTailsTallerLipped, dovetailLipsOnTaller, dovetailStoredLipsUneven,
│   │                     FAULT_REASONS.plain, dovetailLine's plain clause (`; <a> plain at its <J> min edge` …), re-exports dovetailStaggered and
│   │                     dovetailPlainLine
│   ├── falseFront.ts     Add false front (fu 641), THE planner: `falseFrontFace` (the section's gate: one standing, unleaned part
│   │                     whose touching parts all lie on ONE side of its thickness, with at least one at its ENDS narrower than
│   │                     half its width; any outer panel of a box passes, so the section is collapsed) and `falseFrontPlan`
│   │                     (the part sized to the BOX outline: across, the front and its end parts; up and down, the front; plus
│   │                     the overlaps, at its WORLD place; two countersunk through rows on the front from the inside at the
│   │                     Countersunk screw preset's sizes, linked per hole to the plain `Screw` type or a new one). Refuses
│   │                     before anything is written: options, a mirrored container, a Shape-user front (screws), too small,
│   │                     a hole fault, the floor (the bottom overlap trimmed to it by the lowest placement; a box front
│   │                     below it refuses), then an overlap (`addedOverlaps`, for EVERY placement's copy).
│   ├── falseFrontText.ts THE false-front words (no length in any: no → units edge).
│   ├── dovetailBench.ts  the bench drawings' model (spec §5.2, inv 19; → units: formatLengthBare, bare mm in metric; fu 515: each bench's `stations` line, every tick from the board's J-min edge rounded once, an HTML note under figure A): dovetailBenches (one
│   │                     pair per distinct FAULT-FREE tails layout, two equal ends one pair `both ends`), BenchFigure (outline, waste
│   │                     polygons, the chain `p, Te, p, …` at each span's middle, labels by BenchLabelKind, the layout's bounds, figure A's
│   │                     baseline; half-blind: figure B's `lap`, its height `depth + lap`, sockets from the lap plane, the chain at the lap
│   │                     plane, a `lap <x>` label kind; layoutKey appends the lap only when present, and the lip likewise, and an uneven entry's `plainMin`/`plainMax`; the height is the ONE
│   │                     span's length, benchHeight); every string assembled here, never in
│   │                     the component
│   ├── dovetailFixtures.ts TEST-ONLY (never import it from a module): expectPartition, the world partition of a dovetailed corner (the
│   │                     two parts' kept pieces fill the corner square exactly, no shared volume, to 1e-9), read off the INPUT fixture's
│   │                     outside faces (inv 23); used by dovetailPlan.test.ts; half-blind: halfBlindCorner (a through corner with the tail
│   │                     part shortened by the lap, its numbers asserted off the INPUT parts) and expectLapSlab (the slab is the pin part's
│   │                     wood alone); expectPartition finds the tails entry by `depth === thickness − (lap ?? 0)`; lipped fronts: lippedCorner
│   │                     (a half-blind corner with the pin part grown by the lip in world terms, its J faces too with `edges`, through
│   │                     growFaces, each face asserted; returns the rabbet, lip and J boxes) and expectLipRabbet (each rabbet air in both
│   │                     parts, each lip the pin part's wood alone); uneven corners: throughCorner (THE through-corner builder;
│   │                     dovetailGeometry.test.ts' private dovetail() delegates to it) and unevenCorner (Hi grown by the margins through growFaces,
│   │                     the keys by endFacing, its numbers asserted off the inputs; returns the plain boxes); expectPartition reads the tails `Te` over
│   │                     dovetailSpan and picks the tails entry at the box's end of the run
│   ├── featuredJointFixtures.ts TEST-ONLY (never import it from a module): joints on featured parts (Task 1): featuredCases, the
│   │                     eight admitted pairings (plain, joint, feature, both; built by hand: withDovetails entries, notchCuts fingers),
│   │                     expectIntersection (the two-way oracle: volume to 1e-9, a point grid over the part and each joint zone, a
│   │                     watertight mesh), unmatchedEdges (curvesWatertight's check, restated), effectiveZones (the zones less a lapped
│   │                     pins entry's show-face slab), expectEdgesOnSurface, featureEdgesInZone and its control insideFaceControl, expectKeptOverlap
│   │                     (Task 6: a kept overlap's point grid aimed at the overlap, no volume additivity); read by featuredJoints.geometry.test.ts, jointClear.test.ts,
│   │                     jointOverlap.test.ts, panels/BoxJoints.test.tsx, cornerPlanFeatured.test.ts (the planner, both kinds, the slab at turns 0/90/270), featuredJoints.readers.test.ts (the
│   │                     checks' chests, weight, caps, cut list, drawings, Refine), store/featuredJoints.store.test.ts and
│   │                     viewport/featuredJointsPerf.test.ts (a lipped front with a swept ogee, the minimum of 9)
│   ├── resizeEnd.ts      resizeEnd (joinery's resize core, moved from generate/joints/recipes.ts, `onResize` where the Tap was) and the
│   │                     rebase helpers (refaceFromEnd, rebaseAngleCuts, rebaseCurves, rebaseProfiles); recipes.ts still re-exports
│   │                     the four for the unedited tests (fu 495); rebases MORTISES too (hand-placed tenons spec §3.2, fu 721's remedy: `holeRebase.ts`' `rebaseMortises`,
│   │                     the one rebase home; a shrink driving a station or inset negative is refused through `storableMortise`) and FACE BISCUIT SLOTS (fu 857:
│   │                     biscuitSlots.ts' `rebaseBiscuitSlots`, written through `withBiscuitSlots`, the stored array kept when nothing moves) and refuses with a
│   │                     typed `EndCutIntoError` (growForTenon catches it by type, never by sentence); stretchPart calls the last three ONE FEATURE AT A TIME on a one-feature
│   │                     copy (near → the far end, far → the fixed end, inv 64) — never `resizeEnd` itself (inv 64's prohibition)
│   ├── levelEnds.ts      Level the ends (splayed legs §5, inv 57; haunched tenons chunk 2: a stepped mortise whose step reaches an end or lies within the deepest level cut of an end, measured from the NEW end face, refuses with `levelCutsStep` (the end, `the top` / `the bottom`; fu 756 D), via `stepInStock` / `stepLengthRange`, the `stepInStock` clause a backstop; fu 764: a step entering through an END face refuses outright, at that end, never by `eF`'s round-up): levelPlan (two end miters along seamFree's face — on a SQUARE-SET
│   │                     lean, inv 59, one compound miter per end along the larger slope, ties width, `across` the rest, its line
│   │                     through the through centre; dirOf: a dimension's world direction signed by `reversed` —, each end's
│   │                     length change rounded UP to the grid, top through R — the recognised top cut on the axis, else the pivot),
│   │                     isLevelled (the store's no-op guard; grid-bound), levelForLean (fu 463: every recognised level cut's face level, LEVEL_EPS,
│   │                     units-free; legsUnder's tenoned branch), levelledOnFloor (isLevelled without the grid: the top cut, levelForLean, the
│   │                     foot's level face at y 0; the Lean section's stale note), levelCutOf (ANY end miter is a level cut), sameLevelLine (compares `across` too)/depthFromMin; cutLean (fu 1003 (a): the SQUARE-SET lean the top cut was level for, read off its plane, checked by levelForLean; the button's `topAt`/`meet` in store.ts levelDoc; never a turned lean); the refusals, verbatim;
│   │                     round tenons: levelPlan's `opts.topAt` (a given top height, Tenon the legs) and roundUp exported (THE rounding rule); without `topAt`, R's height reads the old top cut along the lean it was level for (fu 1001 (a));
│   │                     apron tenons (inv 57, 67): `mortises` carried (levelEndMortises; LEVEL_CUTS_MORTISE for one the loader would drop), a
│   │                     rect-tenoned part refused first (levelRemoveTenons, `opts.name` the caller's display name), isLevelled planned without the
│   │                     rect-tenon key
│   ├── leanContacts.ts   the checks' lean crossing (inv 38, 39, 57): worldBodyFaces (moved here from designCheck.ts, re-exported
│   │                     there; the lean composed; a body face's `curve` tag carried, no other tag — AI-curves B5, spec Amended (build) A1), levelFaces (±Y within
│   │                     LEVEL_EPS 1e-9; skips a `curve`-tagged face, an arc chord is never level wood, fu 633), overlapArea (plan polygons)
│   ├── leanKeep.ts       Refine's keep (inv 56, 57): keepsExactly (THE predicate: leans, a tilted hole row — angled holes §9 —, a Fu 1099 (b): a wedged round tenon keeps the part whole (`keptWhole`), named 'wedged round tenons' / 'has wedged round tenons'.
│   │                     hasHeads / keptWhole (cornerJointed || hasHeads || hasTaper (fu 449) || hasPointAngle (fu 1082: a 135°/90° twist point, the user's ruling) || hasRectTenons || hasMortises || hasMiterSlots || hasMiterKeys, invs 67, 68, 69; read ONLY at Refine's keep sites: keepsExactly, keptParts' definitions filter,
│   │                     run.ts' guardedKept; inv 56), CornerKind is a string (definitionKind lists box joints, dovetails, counterbores or countersinks, tenons, mortises, splined miters, biscuited miters — both as the ONE joined form `splined and biscuited miters`, fu 831 D —, keyed miters; kindHasTenons / kindHasMortises / kindHasSplines (the mixed form too) / kindHasBiscuits / kindHasKeys), headJoinChanged, tenonJoinChanged (fu 905)
│   │                     round tenon, hasTenons, faulted included — round tenons §9 — or a compound end cut, hasCompoundCut — inv 59),
│   │                     whyKept (the note's reason words; `has a compound end cut` only when nothing else applies, a cleared leg; `has reamed holes`, `has tapered tenons`, `has holes with a 135° or 90° bit point`, fu 1082, which closed fu 449's unnamed reamed part),
│   │                     keptWhy (the done view's per-name reasons, nouns — `leaning`, `round tenon`, `dovetails`, a placement's kind —
│   │                     `Kept exactly as is: Drawer (dovetails)`; the copy review 2026-10-27; model-facing words stay in whyKept),
│   │                     keptParts (THE decision: ROOT stored parts whose resolved form keepsExactly + their
│   │                     Shapes + flat names; box joints, inv 61: also `definitions`, `instances`, `placements` of a kept ASSEMBLY),
│   │                     joinedKeep (fu 682: keptParts' fixed point — the far side of a dowel joint, `dowelJoints`, to a kept unit, and
│   │                     the Shape co-users of what it adds; `KeptParts.joined` the reasons, `dowel` / `link`; kindIsJoined),
│   │                     leaningInAssembly ('lean-assembly'; keptForMoreThanFingers, so box joints alone never refuse), keptAssemblyLinkRefusal,
│   │                     keptNote (the USER-turn note, real bounds, why kept; one line per kept placement), keptUse (the kept set's
│   │                     share of Refine's two part caps, by the run's own counters; `limitLines` subtracts it, fu 442); dovetails (inv 62):
│   │                     cornerJointed (THE corner-joint predicate — a recognised finger set OR a stored dovetail — read at every keep and
│   │                     leave-alone site; keepsExactly = keptForMoreThanFingers || cornerJointed), CornerKind / definitionKind /
│   │                     assemblyKind / kindHasBoxJoints / kindHasDovetails (a kept assembly's words, both kinds when both), whyKept's
│   │                     `has dovetails`, keptAssemblyLinkRefusal worded by the holding definition's kind
│   │                     keptWhole reads hasBiscuitSlots (inv 70); the kind word `biscuited joints` at keptWhy, whyKept, definitionKind and the keptNote
│   │                     header (kindHasFaceBiscuits), so a face-slot-free header is unchanged
│   ├── worldBounds.ts    partBounds / partsBounds, the ONE real-bounds helper (splayed legs §6.1 R2): a leaning part's
│   │                     world box from its LEANED body vertices; lean-free = boardsBounds exactly. Every world-box reader
│   │                     (group move, Copy in a row, section heading/span, Gizmo, framing, explode, Plans dimensions, the
│   │                     drawing's boardBox, the design checks' boxes, Refine's kept note) uses it
│   ├── frames.ts         placeBoard / placeInstance, the ONE composition (inv 46); mirrorPart/withMirror/toLocal (mirrored frames);
│   │                     halfTurnInPlace (R5b): the same wood at the turn half a turn on, flips along the turn-0 X and Z dims (Fit the apron's twin);
│   │                     mirrorFeatures (mirrorPart's feature half: what a mirrored user resolves through, inv 44; tenons by mirrorTenons,
│   │                     dovetails by mirrorDovetails, no key added for a part with none); mirrorInPlace
│   │                     (features mirrored + turn negated, box kept; the checkbox's operation at chain turn 0, used by tests)
│   ├── mirrorCut.ts      mirrorCutAlong (moved verbatim), mirrorCut, clamp (inv 44)
│   ├── tree.ts           occurrence paths, isCovered, worldParts (THE walk), flatDocument; mirroredAt (assembly parity),
│   │                     sideAt (assembly parity XOR the part's own `mirrored` flag, inv 46); treeRows carries a part's flag; storedGroup (where a world part id is STORED: `<container id>/<part id>`, or `shape:<id>` for a shaped part; moved from mortiseJoints.ts, slot joint callouts §3: the Plans lookups `planRelations` and `planSlotJoints` both key on it)
│   ├── treeEdit.ts       every write-back: applyWorldEdits (storageKey), lowerEdit,
│   │                     translateItems, writeBackFlat (inv 46), unlinkParts (THE Unlink document function, inv 45: the store's Unlink and
│   │                     joinery's loose build, fu 905 r2; resolved fields kept, a one-user Shape dissolved, a no-user one pruned), writeBackParts (box joints, inv 61: full after-states, keepWorld, one edit per
│   │                     storage key, regroupShapes); lower/lowerCuts are the exact inverse
│   │                     of a mirrored placement; postureRefusal (flat<->upright across a mirror), turnRefusal (fu 1120 (c): a linked
│   │                     leaning part's Turn, its words `leanTurnLinked` beside `POSTURE_WHILE_LEANING`; read by `updateBoards` and Properties'
│   │                     `TurnField`), sameSideFirst (both by sideAt);
│   │                     lowerOwnMirror (a mirrored user's features into its Shape's hand against withShapeFeatures, inv 44);
│   │                     regroupShapes: exact membership through each user's own flag, flaggedKeys (inv 46, fu 432); dovetails (inv 62):
│   │                     lower and lowerOwnMirror lower them (lowerDovetails), storedValue reads an empty or undefined `dovetails` as ABSENT,
│   │                     groupSignature carries their sorted dovetailValues (and a hardware link's `per`, fu 666), withShapeFeatures carries `shape.dovetails`
│   ├── treeOps.ts        group/ungroup, shareInstance, makeUniqueItem, removeItems, turnInstance;
│   │                     setMirrored / mirroredCopy over placedBox / replaceKeepingBox (mirrored instances); Ungroup's plain
│   │                     path strips a part's own `mirrored` (plainOf); every copy site copies `dovetails` (copyDovetail) when present
│   ├── treeRepair.ts     repairTree, dropUnresolved (load repair)
│   ├── shapes.ts         resolveBoard (THE shape reader; applies a user's own `mirrored` via mirrorFeatures), shapeUsers,
│   │                     prune/dissolveShapes (inv 45); plainOf (strips `shape` and `mirrored`), withoutFlag (a shaped record unflagged);
│   │                     resolveBoard copies a Shape's dovetails, adding no key when it has none
│   ├── links.ts          LINK_FIELDS (the ONE shared/own table), sameShared, linkPlan (inv 45; refuses
│   │                     a member with no occurrence on the source's side of a mirror; `mirrored` is OWN; `mirrorMate`: a user
│   │                     of the source's Shape with the other flag is not "changing"); `dovetails` SHARED (inv 62): sharedOf copies it only
│   │                     when present, sharedPatch reads a present `[]` or undefined as a removal, sameShared compares it in order with ids
│   ├── linksToShapes.ts  the v10→v11 step (and linkByRole's builder; keeps a mirror candidate's `mirrored` flag)
│   ├── cuts.ts           cutRegion, pocketCells, pocketEdges (inv 16's exact grid path), clippedRegion (THE clip),
│   │                     cutShape (THE description of a cut), cutLabel, openSides,
│   │                     storedAsShape, cutsThatRemoveStock, CUT_GEOMETRY_FIELDS (inv 40); stretchCut (inv 64: a rectangular cut
│   │                     across a stretch line — near keeps its distance to the fixed end, far to the moving end, a crossing cut grows its
│   │                     one length on `d`; on a shrink it must cover the removed band, else `'crosses'`; the SAME object when unchanged)
│   ├── angleCuts.ts      AngleCut model (inv 48): compoundCut / compoundFields / sawSettings (typed compound miters, fu 470; compoundMiter.test.ts),
│   │                     ANGLE_CUT_FIELDS (inv 40), keptHalfSpace, depthAt/zeroStation, depthAtCross /
│   │                     deepestCorner (a compound miter's full depth, schema 25, inv 59: every corner or disc-edge reader; deepestCorner all
│   │                     four corners), hasCompoundCut (THE predicate: joinery's compoundRefusal, Refine's keepsExactly), touchedRegion
│   │                     (the box a cut can remove) / splitRegion (a cell split around it: contact's flat wood),
│   │                     mirrorAngleCut (inv 44), deriveKind; the shop-field conversions per kind — taperFields,
│   │                     MiterFields/BevelFields (stored slope RATIO, miterRatio 45° → 1; miterFields null for a compound miter; compoundLongCorner, its long corner for the bench line, TFa), ChamferFields (12 canonical
│   │                     CHAMFER_EDGES, exact legs) — each with its xCut writer and default; endCutOf (THE end's own cut: none, its one end miter —
│   │                     a round or rect tenon's tip —, or 'other'; moved here from roundTenons.ts, splined miters Task 3); endMiterOf (the end's one miter whatever chamfers stand beside it, fu 1207 (a): slots, kerfs, the corner search, a bore's entry); imports only types/geometry
│   ├── angleText.ts      angleLine (THE bench line for every angle cut; faceName: a length face is an END),
│   │                     shortPointLine (corner minimum, fu 281, a compound end's corners through depthAtCross; an end chamfer leaving a tongue
│   │                     excluded, fu 385), angleDegrees (→ units); the compound miter's bench line (inv 59); Stop it's words (fu 894: STOP_CHAMFER_BUTTON,
│   │                     stopChamferTitle, stopChamferWithheld)
│   ├── angledRefusal.ts  TaperConflict / taperJointRefusal; AngleConflict / jointRefusal (THE joint-refusal message, one sentence per part)
│   ├── holeTilt.ts       THE tilt math (angled holes, schema 23, inv 50): acrossOf (moved here from holes.ts, re-exported), isTilted,
│   │                     bitVector (board-local, unnormalised, face-axis component ±1), tiltDegrees / tiltResultantDeg /
│   │                     tiltSightlineDeg (lean.ts' two conversions restated — an import would cycle — and pinned equal by test),
│   │                     withinTiltBound (THE bound, loader and store), retilt (the edit rule: a new face/from drops the tilt)
│   ├── roundTenons.ts    THE round tenon (schema 24, inv 58): TENON_FIELDS (inv 40) / tenonValues / sameTenon / copyTenon, tenonsOf, a sloped shoulder (fu 478, schema 87): `shoulderStationAt`, `innerShoulderAt`, `shoulderSides`, `buildsAsBodies`, Fu 1099 (h) (schema 73): `wedgeAngle` (the kerf's turn, in TENON_FIELDS), `foldKerf` (the ONE normaliser: 0.1° rounding, then into (−45°, 45°] about the nearer spread), `kerfTheta` (the ONE reader of the kerf's direction), a mirror reverses it; Fu 1099 (b) (wedged round tenons, schema 72): the wedge group on a tenon (`wedges: 1`, `wedgeDepth`, `wedgeKerf`, `wedgeSpread`, `wedgeMaterial`/`wedgeFat`) in TENON_FIELDS; `tenonValues` NAMES an optional field (`depth=5`), so two optional fields of one value are never one tenon; `tenonFaults` gains `wedges` (keys partial, depth ≥ length, kerf ≥ the TIP: one central kerf's exact bound) and `wedge-fat`; `bodyTenons` (tapered OR wedged: built as bodies, never view curves) is what every "built as bodies" reader asks; `taperedTenons` is retired (every reader meant this; Refine has its own local predicate).
│   │                     hasTenons, tenonAt, withTenons (canonical order; an empty list REMOVES the key), mirrorTenons / lowerTenons
│   │                     (inv 44: the ends swap along the length), TENON_STEP / tenonStep (1/64", 0.1 mm; a TYPE-only Units import, no
│   │                     → units edge), endCutOf (RE-EXPORTED from angleCuts.ts since splined miters, so miterSlots.ts reads it without a cycle), shoulderAt,
│   │                     tenonZone, tenonFaults (THE fault decider: too-wide, too-long, cut-reaches-shoulder, meets-feature —
│   │                     conservative boxes, curves and profiles through featureRegions' shapedFeatures over profileView; its disc
│   │                     to featuresMeeting exempts a straight profile clear of it, fu 467),
│   │                     addedTenonFaults (the edit rule), defaultTenon (spec §4; a `metric` boolean, not Units), builtTenons (THE list
│   │                     of tenons that build: fault-free, memoised per board object, frozen), onTenonSurface (snapPoints: no sloped-face
│   │                     corners on the round side), tenonViewCurves (the waste as two overlapping square-span view curves, ids
│   │                     `tenon/<id>/a|b`; appended by profiles.ts' geometryBoard); joint callouts: tenonHolding (the built tenon whose
│   │                     round surface holds an edge: the drawing's tenon tag) and tenonOfViewCurve (THE one reader of the view-curve id)
│   │                     fu 449 (schema 70): a TAPERED tenon (`taper`, `TENON_FIELDS`): `tenonSlope`/`tenonTip` derived, `bodyTenons` (the built tapered or wedged ones, read by `bodies.ts`, `drawing.ts`, `rectTenonDrawing.ts` and `boardUVSignature`; replaced `taperedTenons`, retired in fu 1099 (b)), `taper-closes` under a 1/16" tip; never a view curve
│   ├── rectTenonDrawing.ts  a ROUND rect tenon's Plans silhouette generators from its own stadium (`rectTenonSilhouettes`, fu 926, inv 16; the round mortise's rule in holeDrawing.ts), tagged with the tenon's id; empty for a part with no built round tenon. Also a TAPERED round tenon's (fu 449): its cone's silhouettes (`taperedTenonSilhouettes`, over `holes.ts`' `coneGenerators`) and its edges' own-wood probe lift (`taperedEdgeLift`)
│   ├── shoulders.ts      THE shoulder home (fu 417), numbers-only, no → units edge: endShoulder(b, d, end, edge) / runOf(b, d, edge), the local coordinate where a part's own features end the run of one edge (`CurveEdge`: dim + side) at an end. (a) tenon-shaped end cuts reaching the edge (one shared inner bound; the slab remainder one box), (b) a stored rect tenon (square end only), (c) a round tenon (`shoulderAt`); sources that disagree give null; nothing stored. Imports cuts, rectTenons, roundTenons, angleCuts, tolerance
│   ├── curvePlace.ts     where a shifted Bow or Rounded corner sits and the run-aware writers (fu 417, inv 53): bowPlace (`edge` / `shoulders` / `across` / `short` / `literal`) (`across` only when the extent passes a shoulder, else `short`, R9) and cornerPlace (`corner` / `shoulder` / `literal`) read a BowFields / CornerFields against `runOf` / `endShoulder` within CURVE_EPS; bowOnRun / cornerOnRun write a Bow or corner over the run (the run's ends stored as the stored ends when within CURVE_EPS, so a same-rise rewrite is the same numbers), defaultBowOnRun / defaultCornerOnRun / defaultCornersOnRun are the presets, curveAsOnRun a kind change. Its OWN file, not curves.ts: `curves` -> `shoulders` -> `cuts` -> `curves` is a cycle that changed what the biscuit modules computed at load (155 tests), so curves.ts never imports shoulders or this file and stays a leaf; model-facing readers (`curveWorld.ts` `worldOf`) stay strict. Imports curves, shoulders, types; curves.place.test.ts, curves.writers.test.ts
│   ├── rectTenons.ts     THE rectangular tenon (schema 37, wedge kerfs 38, inv 67), no → units edge: kerfSlabs (the n + 1 wood slabs between kerfs, board-local across the width) / kerfBottomPlane (the tip plane moved wedgeDepth back) and the `'wedges'` fault (wedgesFault: count 1..3, depth < length, no empty slab), RECT_TENON_FIELDS (inv 40, with wedges / wedgeDepth / wedgeKerf) / rectTenonValues /
│   │                     sameRectTenon / copyRectTenon, rectTenonsOf, hasRectTenons, rectTenonAt, withRectTenons (canonical order; an empty list
│   │                     REMOVES the key), mirrorRectTenons / lowerRectTenons (inv 44: flag flips), shoulderPlane (the tip plane — the end face or
│   │                     its ONE end miter's kept half-space — moved `length` back; null with no tip), tenonHalfSpaces, rectTenonFaults (THE
│   │                     decider: size — strict both sides —, end, length, clear through roundTenons' featuresMeeting), builtRectTenons (THE list
│   │                     that builds, judged on profileView, memoised per board object, frozen), onRectTenonSurface (the drawing tag, by geometry,
│   │                     ruling R2), rectTenonWaste (stockProbe's air: the waste and a built tenon's kerfs, a haunch strip as wood), rectTenonCorners (snap points), haunchCorners (a haunch strip's eight corners, snap points too, fu 762; its edges draw as plain body edges); bodies.ts' last step builds it (inv 48);
│   │                     haunched tenons chunk 2 (inv 67, schema 38): `hasHaunch` (the group is all-or-none, `haunchFrom` tells), `sectionOf` (EXPORTED: the tenon's `[lo, hi]` across width and thickness, each placed by side flag and inset), `haunchHalfSpaces` (the strip: six half-spaces — shoulder, haunch end, the tenon's width face and the outer face `haunchInset` in from the PART's face on `haunchFrom`'s side, the two thickness faces; null without a haunch or a tip), the `'haunch'` fault (`haunchFault`, after `wedges`, before `clear`), `mirrorRectTenons` flipping `haunchFrom` with `widthFrom`;
│   │                     rectTenons.test.ts; hand authoring (spec §3): tenonOffset / tenonPlace (a SIGNED offset toward the max face ↔ a side flag
│   │                     plus inset, exact round trip on dyadic values), addedRectTenonFaults (an add refuses any fault, an edit only an ADDED
│   │                     one, by faultOfKey), rectTenonClearHits
│   ├── mortiseFit.ts     Mortise to fit (hand-placed tenons spec §5, inv 67): THE fitting planner. `mayFlare` (which tenon's mortise may flare; blind = fox wedging, fu 753). mortiseToFitPlan (pure, in the WORLD, no → units
│   │                     edge; the two refusals' lengths are formatted in rectTenonText.ts): finds the receiver by the shoulder plane's NORMAL (a mitred shoulder on a raked leg) with kept wood TOUCH past the shoulder toward the tip (a proud tip needs no stock), plans THROUGH first for D then through (L ≥ D − TOUCH) / blind (L + c < D) / BETWEEN refusal, a wedged tenon refusing blind, plans through aprons.ts'
│   │                     `mortiseFor` in BOTH section pairings (width edge first; the thickness edge as `up` when the width edge gives a non-finite or
│   │                     larger-magnitude twist, a tie takes the width edge), searches the receiver's KEPT wood for the face, and refuses unless
│   │                     `seatedInMortise` holds (legRefusal with Mortise to fit's own container/mirror sentences, `MORTISE_FIT_*`; a shallower twin of the planned mortise refuses `MORTISE_FIT_SHALLOW`, a blind one at a planned through one's place `MORTISE_FIT_NOW_THROUGH`; haunched tenons chunk 2: a haunched tenon FORCES the `width ↔ long` pairing and plans the step through `mortiseFor`'s `haunch`, `stepTwin` (a mortise at the planned place differing only in its step: `MORTISE_FIT_STEP_CHANGED`)); FitPlan; the store's `mortiseToFitCheck` runs it plus the store gates, `mortiseToFit` edits; Fit again (fu 738): `mortiseRefitPlan` over `emptyMortise` (which empty mortise it takes), sharing `aimMortise` / `judged` / `planned`; mortiseFit.test.ts, mortiseRefit.test.ts
│   ├── cutToFit.ts       Cut to fit (fu 739, inv 67): THE planner of a tenoned end's cut to the face its centre line meets. cutToFitPlan (pure, WORLD,
│   │                     no → units edge; words in rectTenonText.ts): the target, the shoulder's slopes, the miter (plain, across the
│   │                     thickness, or compound), the new length; writes through growForTenon's `tip`; cutToFit.test.ts. cutEndToFitPlan (fu 1209 (b)): the same for an end with NO tenon, leaning parts too (growForTenon's `bare`), offered in Angles' + Add menu; miteredEndsOnFaces, the Lean stale-level note's exemption; cutEndToFit.test.ts
│   ├── slidingJoints.ts  THE sliding-dovetail recogniser (fu 500, schema 90, inv 67), no → units edge, read by the checks, the explode, Refine and Joinery: slidingJointsOf
│   │                     (each seated tail once), socketFaults (size, closed, meets), slidingHalfOf (either half, seated or not), slideWays (out of the open ends);
│   │                     tests slidingDovetails.test.ts, store/store.slidingDovetails.test.ts, generate/slidingRefine.test.ts
│   ├── slidingDovetails.ts Sliding dovetail the joints and Remove (fu 500; apart from the recogniser, since it reads the checks): slidingButts, slidingDovetailPlan,
│   │                     slidingAmong, removeSlidingPlan, removeSlidingHalfPlan (a row's Remove: the whole joint), SLIDING_ANGLES
│   ├── panelFrames.ts    FRAME AND PANEL in one action (fu 1223): panelFrameOf (which selected parts make a frame: stiles, rails, muntins upright or across, each opening by its four neighbours, or four parts mitered at the corners), panelFrameDefaults, panelFramePlan (grooves or rabbets, tenons, mortises, panels, the stops behind them, all or nothing); panelFrames.test.ts
│   ├── stubTenons.ts     THE stub-tenon recogniser (fu 1226 (b)): stubTenonsOf (a plain tenon held by one plain groove, no mortise); read by panelFrames.ts and PlanFigure.tsx; stubTenons.test.ts
│   ├── panelFrameText.ts its words (→ units)
│   ├── slidingDovetailText.ts THE sliding-dovetail words (→ units)
│   ├── tenonGrow.ts      growForTenon (hand-placed tenons spec §3.1): Add tenon's and a tenon edit's grow — resizeEnd at the tenoned end
│   │                     (a shrink refuses through storableRow, storableMortise and, fu 857, storableBiscuitSlot: rectTenonShrinkCuts)
│   │                     (shoulder on the old end, exact; the end's miter kept, so it moves out as the tip), every Shape user grown at its
│   │                     own end with the list mirrored through sideAt/mirrorDim, writeBackParts (keepWorld), the link post-condition;
│   │                     refuses a leaning part, an unre-faceable end cut, a shrink losing a hole row or mortise; tenonGrow.test.ts
│   ├── mortises.ts       THE mortise (schema 37, through 38, round ends 48, flare 92 (`isFlared`, fu 750: `mortiseFrame` alone knows it; flaredMortise.test.ts), inv 67; hole-like, NOT in the bodies, inv 50), no → units edge: mortiseGroove (THE panel-groove recogniser, fu 759; `flatMortiseFaults` the decider without its exemption, for aprons and loose tenons; `MortiseShape.groove`, flushEdge), roundEnded (THE round-ends predicate: `ends: 'round'` or a Domino, never tilted, fu 898), the stadium rings (`MortiseShape.round` at HOLE_SEGMENTS / 2 per end, drawings at DRAWING_HOLE_SEGMENTS / 2) from hulls.ts' stadiumRings (moved there in fu 926), drawnMouth / drawnBottom (the DRAWN rings: the stadium, else `mouthRing` / `bottom`), mortisePrism is the DRAWN prism (the round rings or the MAIN rectangle); mortiseAcrossPlace (a mortise centre's across place from its across dimension's min side: Again's kept rows and the Plans key, fu 902), mortisesAgree / sameMortiseBox (THE "same mortise" tests: every MORTISE_FIELDS field, numbers to 1e-9; the same box once both are written from their 'min' sides; moved here from aprons.ts in fu 940 so Add apron and Loose tenon the joints share them), fromOtherFace (fu 1131: the same through hole stored from its other face, its pin's numbers with it), mortiseClearance (THE clearance past a tenon's tip, 1/16" / 2 mm; moved here from aprons.ts, fu 674, so looseTenons.ts reads it without the planners' import graph), `sizeFaultIsStep` (a `size` fault caused by the step alone, for its sentence), `stepLeavesStock` (the edge clip's test: a usable step not in the stock); isThrough / mortiseDepth (THE depth reader: stored for a blind mortise, the axis length between the entry and opposite face planes for a through one, which stores NO depth; the exit mouth is the section slid onto the opposite face, `mortiseLines().exit`, `MortiseShape.through`), MORTISE_FIELDS (inv 40) /
│   │                     `Mortise.pegMaterial` (peg wood, schema 60, fu 1067: a solid id, only beside the pin group; in MORTISE_FIELDS / OPTIONAL_KEYS, last),
│   │                     mortiseValues / sameMortise / copyMortise, mortisesOf, hasMortises, withMortises, mirrorMortise(s) / lowerMortises (flag
│   │                     flips), mortiseAxis (bitVector normalised), mortiseFrame (THE frame: centre, axis, long, short, mouth, bottom; the
│   │                     flag-relative σ and the stored twist), insideMortise, mortiseRegion, mortiseFaults (THE decider: size, tilt, off-flat —
│   │                     the PRISM's box against cuts, zones, curves and profiles; bands with or without `bandTypes` (bandsMeet) —, breaks-out,
│   │                     meets — hulls.ts' hullsMeet against other prisms and holes' boreHull; `mortiseHulls` exported for miterSlotFaults), boreMeetsMortise (holeFaults' meets-mortise), builtMortises;
│   │                     the step (haunched tenons chunk 2, inv 67; a second convex piece): `hasStep` (the group is all-or-none, `haunchSide` tells), `stepUsable` (THE existence predicate: group present, finite, positive and `haunchDepth` short of `mortiseDepth`; a failing step is a kept `size` fault and nowhere else), `stepCentre` (the centroid of the step piece's 8 corners; PINS `haunchSide`'s flag convention), `stepToward` (the stock side the long step points nearest to; the text and the exemption read the same answer), `stepEnd` / `stepTrim` / `stepInStock` / `stepLengthRange` (the receiver's end the step may run out through, the trim onto it, whether it stays inside, its extent along the length for Level the ends), the per-piece `piecesHulls` and faults with the ONE exemption;
│   │                     the mesh/drawing/probe side: MortiseShape, mortiseShapes, mortisePrism (holePrism's form, caps pushed out by PRISM_EPS),
│   │                     mortiseTouches, inMortiseAir (the mouth is air), mortiseInStock, shapeRegion, mortiseLines (a faulted one clipped to the
│   │                     stock; `.step` the step's own edges, its inner edge undrawn), `mortiseDrawState` (`clean` / `runsOut`, the faults computed ONCE), `stepRoles` (the step's corners by ROLE per short side), `mouthRing` (the whole opening on the entry face as ONE quad, memoised), `stepPrism` (the step piece's half-spaces; `withoutRunOutSlots` clips by it), onStock; hand authoring (spec §4): addedMortiseFaults(before, after, id) (the differential rule behind updateMortise and
│   │                     panels/curveRefusal.ts' `mortiseRefusal`); mortises.test.ts, store.mortises.test.ts (store: links, removal, lean, level, round-tenon gates), mortises.endFace.test.ts (a mortise in END grain, `face: 'length'`: the frame, each fault clause, lines, caps, snaps, mirrors and an end miter; fu 674's new ground), mortises.curveTangency.test.ts (fu 1023: a floor on a curve faults, a wall on one passes, the long-Bow and thumbnail float cases); the drawbore pin's bore (fu 711, inv 67): hasMortisePin, mortisePinHole (through, or BLIND `pinDepth` deep for a stopped pin, fu 1058), mortisePinFaults (THE pin decider, never `mortiseFaults`: leaves-mortise, too-wide, off-centre, stops-short and breaks-out (fu 1058), tilted, meets), pinFarWall (the far side wall from `pinFrom`'s face, `mortiseFrame`'s corners), MIN_PIN_SKIN (1/16"); stoppedPin.test.ts
│   ├── tenonJoints.ts    THE tenon joint (round tenons §5, invs 38, 39; the FIRST exception to "holes are ignored", dowelJoints.ts the second): seatedIn (builds, single bore, same diameter, boreAlongAxis,
│   │                     enters by > TOUCH, a blind bottom not passed by the tip's FURTHEST point, tipFarthest — exported; a compound tip's
│   │                     max(0, centre − r·hypot(k, rise)), inv 59; LAST, a fault-free bore, holeFaults: code review R10), tenonJoints (every seated
│   │                     tenon in a flat document, world order, the FIRST match wins), staleTenonOf (a found leg's top tenon seated in
│   │                     none of the seat's bores: the Holes section's note), withoutTenon (world bodies clipped to the shoulder's kept
│   │                     half-space: the overlap waiver and checkedLevelFaces), tenonMeetsBore (the overlap's mismatch hint)
│   │                     fu 449: `seatedIn` seats a reamed pair at ONE angle, coaxial, opening toward the shoulder, within `SEAT_TOL` = 1/64" at the mouth; `tenonMeetsBore` matches a reamed pair by angle
│   ├── mortiseJoints.ts  THE mortise joint (apron tenons spec §5.1, invs 38, 39, 67; the THIRD exception to "holes are ignored"), in Fu 1099 (b): `roundWedgeGrainRisks` (a wedged round tenon seated, `tenonJoints`, in a THROUGH hole of a solid part, its `wedgeSpread` across the grain: THE rule `wedgesAcrossGrain`, now taking the spread dimension) and, fu 1099 (h), `wedgeSquareTo` (the turn that squares a round tenon's kerf to the seated through receiver's grain, null when there is none, replacing `wedgeSpreadFor`), `kerfOffSquare` (how far the kerf sits off square, for the note) and `wedgesAcrossGrain` reading the turned direction (`kerfTheta`) for round tenons.
│   │                     (fu 1131: `seatSide` THE side a tenon enters by, mouth or a through one's exit; `seatedInMortise` = it is not null; `mortiseJointsOf` THE claim, mouths first; `pinAtShoulder`, a pin read from the tenon's shoulder; `asEntered` for one joint's words; throughEitherFace.test.ts)
│   │                     the WORLD: seatedInMortise (built, fault-free with the band types, a parallel axis (either sense for a plain through one, fu 1131), edges parallel and sizes
│   │                     equal in either pairing at 1e-9, centre line and shoulder plane within TOUCH, length ≤ depth + TOUCH for a BLIND mortise only; a THROUGH one has no length condition; condition 7 (`haunchSeated`), the haunch BOTH or NEITHER: width ↔ long only, the strip on the step's WORLD side (`stepCentre`), its world width = `haunchLong` at 1e-9, `haunchLength ≤ haunchDepth + TOUCH`),
│   │                     throughRelation / throughRelations / relationKey (THE lookup key) (flush, proud or short by |length − mortiseDepth|; Properties tenon line and Plans key only, never the cut list), wedgeGrainRisks (fu 752: a WEDGED tenon seated in a THROUGH mortise whose wedges, spreading along its part's width, run nearer ACROSS a SOLID receiver's grain than along it, |cos| < √½, world directions with the lean composed through `toWorld`; the private `wedgesAcrossGrain` is THE rule; the Properties tenon row's note only, never a check kind), planRelations (the Plans key's lookup, from the WHOLE document's world parts mapped back to the stored tenon through tree.ts' storedGroup; none unless every definition copy / Shape user agrees), mortiseJointsOf (the joints over parts + band types, for a caller with no document), trioMortiseTenons / TrioMortiseTenon / MortiseTenonOf (fu 714: the Plans sheet's M&T lookup over ONE trio's drawn parts, one `mortiseJointsOf` call; keys `${partId}|tenon:${id}` / `${partId}|mortise:${id}`, both halves → ONE object carrying the joint key `mt:<tenon part>|<tenon>|<mortise part>|<mortise>` and the pair's relation; the private `pairOf` is the ONE pair reading `throughRelations` shares; no text, no → units edge), mortiseJoints
│   │                     (world order, one joint per tenon and per mortise; `[]` with no mortise), withoutRectTenon (world bodies clipped to the
│   │                     shoulder's kept side: the overlap waiver); mortiseJoints.test.ts (posts and a raked pair; mortiseFor-derived mortises)
│   │                     drawbore (fu 711, spec D3: THE recogniser of a seated pair's pins, read off the pair's own parts: drawbored with the
│   │                     derived draw (the mortise's `pinAt` through `pinAtShoulder`, less `tenon.pinAt`), `0 < draw ≤ 1/8"` and equal diameters, both 1e-9, the bores parallel in the
│   │                     world and (D11) coaxial but for the draw, nothing across to 1e-6; else misaligned; one side only half; null unpinned; the
│   │                     Plans key's caller is featureKeys.ts), tenonPinOffsetFor / mortisePinOffsetFor (D11: the offset that puts one half's
│   │                     bore on the other's axis, world projections; `setDrawbore`'s). fu 1063: all three read a pair's CENTRE
│   │                     (`tenonPinAxis`/`mortisePinAxis`, never index 0), and `drawbore` reads a spacing mismatch as misaligned.
│   │                     pinSense (fu 1064, pin stagger spec G5: σ, +1 when the tenon's `+` width runs along the mortise's `+` long in the
│   │                     world, else −1; THE reading of two halves' stagger frames: `drawbore` needs tenon stagger = σ × mortise stagger,
│   │                     `drawborePlan` decides each half's by it, the panel shows a lone tenon's in the mortise's frame by it).
│   ├── drawbore.ts       pinHoles (fu 711, drawbore pins spec D5): a part's DERIVED drawbore bores (`tenonPinHoles` on a BUILT tenon,
│   │                     `mortisePinHoles`: two per half for a pair, fu 1063, one row, index 0/1), each only with its pin decider clean, `tenonPinFaults` / `mortisePinFaults`), rows `pin:<feature id>`,
│   │                     appended ONLY to `partGeometry(b).holes` (bodies.ts), never `boardHoles`; no fault reader sees one; drawborePins.test.ts.
│   │                     defaultPinOffset (D11: the panel's default mortise `pinOffset` from None: 0, else +long/4, then −long/4, the first
│   │                     whose pin is clean, so a corner leg's second pin clears the first; judged right through, before the side and depth;
│   │                     ONE pin only). defaultPinSpacing / defaultPairOffset (fu 1063, two pins spec T7: the panel's Two: half the flat run on
│   │                     the grid; the first wholly clean of k·flat/16 on the grid, k = 0, +1, −1 … ±4 that leaves every other unpinned mortise
│   │                     that could take a pair room for one (fu 1065, `roomForPair`), else the first clean, else 0; both judged by the one
│   │                     `candidateFaults`). A TYPE-only `Units` (no → units edge; the grid is `geometry.ts` `snapToGrid`).
│   ├── pinPlace.ts       The stopped drawbore pin's derived readers (fu 1058, stopped pin spec S5, S6), no → units edge (a TYPE-only `Units`; the
│   │                     grid is `geometry.ts` `snapStep`): pinMouthCover (THE covered-mouth reader, a NOTE never a fault: the first other world
│   │                     part whose `worldSolids` share volume with a 1/32" slab over a mouth's square, `worldBox`-mapped; the joint's own tenon
│   │                     part excluded whole, since `worldSolids` reads a tenoned part as its full section), stoppedPinDepth (far wall + d + 1/16",
│   │                     rounded UP to the grid, unbounded), defaultPinPlace (the panel's side and depth from None: an uncovered side, `min`
│   │                     first; stopped when the far mouth is covered and the depth holds under `MIN_PIN_SKIN`; ONE mortise: the target's rule,
│   │                     `defaultDrawborePlace`'s fallback). Here, not in drawbore.ts: it reads designCheck.ts, which imports bodies.ts, which
│   │                     imports drawbore.ts (a cycle); stoppedPin.test.ts.
│   ├── roundPinPlan.ts   `setRoundPin`'s decision, pure (fu 1099 (d), round pins spec R7): the closure over shared storage (`closureOf`), the target
│   │                     deciding and every other member worked through the world; `defaultRoundPin`, `roundPinView` (the panel's reading). `followPins` (fu 1113, the leg follow's re-pin) and `followSocketPins(before, after, rows?)` (fu 1118, a re-bore's re-pin; fu 1119 limited to the re-bored rows; fu 1117: a turned part's pin rows first take the face now facing the same world way, `turnedSide` through `axisFrame`, all at once so a closure's rows agree). `staleLegPins(before, after, seatId)` (fu 1120 (a), Bore leg sockets only, before `followSocketPins`, also when the re-bore changed nothing): a joint re-seated from stale (or Q1 (b)'s seated `half` pair on the pressed seat) takes its pin from its LEG: `staleSpec` plans it along the tenon pin's world line (the row's own side when on it, else the nearest face, `roundPinSides`' order), depth and peg wood the row's or the displaced pins' pool; a stray row half under a bare tenon cleared first (never a closure holding another pin); scoped to the pressed seat and a copy the re-bore rewrote; `legAt` is the one leg-place conversion (shared with `pinOnLeg`). `repinOne` (both follows' and the button's writer) drops a re-pin that would move a pin that read pinned or drawbored going in (`keepsPinned`, fu 1120 (c) D4), after judging it again with every such row's stored `pinDepth` put back (`keptDepths`, fu 1127: a closure re-plan re-snaps a partner's stop; tests store.repinDepths.test.ts).
│   ├── socketPins.ts     the socket half of a round pin (fu 1099 (d), spec R3): `socketPinHole` and its ONE decider `socketPinFaults` (inv 58's PROHIBITION); fu 1106: a stopped bore (`pinDepth`), a tilted socket judged by extent along the bit, `socketPinFarWall` (the stop's ONE far-wall reading); fu 1122 (b): `leavesSocket`, `leaves-socket` across the whole socket (the mouth and far faces by `cos α`, a blind floor by the wall's `R·|cot θ|`, a reamed wall solved on its cone; tests socketPins.leaves.test.ts, a sampling oracle).
│   ├── pinCrossings.ts   a pin's CROSSING of its socket or mortise (fu 1122, pin crossings spec D1, inv 50): `withCrossings` (called in `partGeometry` only) sets `Hole.crossing` (the pin's entry and exit loops, index-aligned with its mouth ring) and the same arrays as `Hole.windows` / `MortiseShape.windows`; socket loops by a quadratic per generator (cylinder, tilted, or a reamed cone), mortise loops on the two long walls' planes; `windowTriangles` (fu 1122 (a)) triangulates one of its windows, the upper and lower bands ZIPPED column by column plus a side triangle each end, only the layout's vertices (watertight), checked wound as the outer, else null and `windowWall` earcuts; tests pinCrossings.test.ts, pinCrossingMesh.test.ts' sweep; `socketWindows` is the ONE socket window layout (unrolled wall, each loop within the private `WINDOW_HALF`, 75°, a per-vertex clearance to the wall's top and far rings): `withCrossings` attaches only what it lays out, and grainTiling's `windowWall` triangulates that same layout; a pin pairs with the socket or mortise it actually crosses (the id scopes are separate); anything else attaches nothing. `Hole.crossing.cavity` names the cavity; the printed readers' three line solvers (fu 1122 D6, inv 50) on the same per-generator solves (`socketRoots`, `mortiseHits`): `cavitySpan`, `boreSpan`, `crossingLoops` (Plans' `holeDrawingTagged`; the diagram's `breaks`). pinCrossings.test.ts; Plans' in pinCrossingDrawing.test.ts (master snapshots for what does not change); the diagram's in diagramPins.test.ts and panels/PartDiagram.pinCrossing.test.tsx; the mesh, rims and void readers' tests in viewport/pinCrossingMesh.test.ts (sampled areas, watertight, master's bytes).
│   ├── drawborePlan.ts   `setDrawbore`'s decision, pure (moved from store.ts, fu 1058; fu 1067: `DrawboreSpec.pegMaterial` onto every member mortise,
│   │                     a non-solid id refused `PEG_WOOD_NOT_SOLID`, the carry and `keepsEveryPin` carry and compare it): drawborePlan (spec D4, D6, D11: the closure written in one
│   │                     document, the offsets, ONE writer per owner, refusals), drawboreClosure (THE closure walk, private: every seated joint
│   │                     sharing a stored tenon or mortise with a member), defaultDrawborePlace (stopped pin spec S6 on the WHOLE closure,
│   │                     the owner's ruling: a side whose entry is clear on every member, else `defaultPinPlace`; stopped at the LARGEST
│   │                     `stoppedPinDepth` any member needs when any far mouth is covered; through when `drawborePlan` refuses it; judged
│   │                     through `drawborePlan` itself, so the store never refuses the default); carryDrawbore (fu 1062: a NEW seated
│   │                     joint reading half takes the pin of a drawbored member of its closure, by `drawborePlan` targeting that member
│   │                     with its own spec; accepted only unrefused, every stored pin kept and the new joint drawbored; run inside the
│   │                     ONE edit of `addApron`, `fitApron`, `mortiseToFit`); DrawboreSpec. store.drawbore.test.ts. fu 1064: the
│   │                     staggers are decided per stored feature beside the offsets (the target mortise's from the spec, every other by
│   │                     σ, `pinSense`), checked after the write (`DRAWBORE_TWO_PLACES`, defensive), carried and compared by the carry.
│   ├── hulls.ts          Convex-prism hulls and the separating-axis test (splined miters Task 3, moved verbatim from mortises.ts); stadiumRings, THE stadium (inscribed half circles on the longer side's ends; a round-ended mortise's and a round-edged tenon's, moved here from mortises.ts in fu 926 so rectTenons.ts reads it without an import cycle): dot / cross /
│   │                     len / unit / at, SIGNS, Quad, Hull, hullOf, boreHull, hullsMeet (touching is meeting); prismPlanes (any convex ring: N sides then the two caps, a quadrilateral byte for byte as before, fu 898; caps pushed PRISM_EPS, or `push`) and clipSegment (moved Task 5);
│   │                     ConvexPiece, convexPiece (planes → vertices from plane triples, volume as pyramids from the centroid; null when empty), piecesMinusBox
│   │                     (a piece minus an axis-aligned box: outside(face i) ∩ inside(faces 1..i−1); through splines §4a).
│   │                     A LEAF: imports types, geometry.ts and holes.ts only, never mortises.ts or holeFaults.ts (so mortises and miter slots share it, no cycle)
│   ├── miterSlots.ts     THE miter slot (schema 39, `through`/`material` 40, inv 68; `isThroughSlot` the ONE through predicate, `stoppedRun` the narrowing helper that throws on a through slot (every remaining caller is behind an `isThroughSlot` guard: a type-narrowing backstop); hole-like, NOT in the bodies), no → units edge: MITER_SLOT_FIELDS (inv 40) /
│   │                     miterSlotValues / sameMiterSlot / copyMiterSlot, miterSlotsOf, hasMiterSlots, withMiterSlots (THE canonical order, C13, its private `canonical`:
│   │                     end min first, then station, stable; an empty list REMOVES the key), mirrorMiterSlot(s) / lowerMiterSlots (inv 44: one flag flip per
│   │                     dimension, re-sorted), MiterSlotFault (the kinds; the decider is miterSlotFaults.ts); the face and the prism: slotMiter (the usable end
│   │                     miter: endMiterOf's, single slope, face 'length', miterFields non-null), slotFace (THE face frame: o, u, v, n, U × V; exact
│   │                     orthogonality, u not normalised on a frame miter), slotPrism (mouth and floor; a THROUGH slot's mouth the whole face, its floor sheared along u onto the width faces), slotHull (its wall-edge axis floor[0] − mouth[0]), slotPlanes (sectionCaps' half-spaces, PRISM_EPS),
│   │                     slotStockPlanes (private; duplicates mortises' stockPlanes, fu 785), segmentMinusBox (private; a segment minus a closed region box, dropping a remainder within HOLE_EPS of the box: the 45° sliver, TS-R14), miterSlotLines (mouth, walls, floor; a faulted slot's clipped to the stock; a THROUGH slot's also minus every rectangular region box, passed in by the caller, `stockChecks` being unimportable here, each GROWN past the stock faces it reaches, `grownRegion`, so only a region face interior to the stock is a wood edge; a sliver within HOLE_EPS of a box is dropped), grownRegion / inRegionClosed (snapPoints.ts' through-slot centre test), miterSlotSignature (a cache key's tail, ''
│   │                     slot-free); miterSlots.test.ts, miterSlots.frame / .mirror / .lines tests, treeEdit.miterSlots.test.ts, store.miterSlots.test.ts
│   │                     BISCUITS (biscuits spec §3, inv 68, schema 42): `biscuit` in MITER_SLOT_FIELDS (copied by miterSlotValues / sameMiterSlot / copyMiterSlot, never flipped by the
│   │                     mirrors); BISCUIT_ARC_STEP (the curves.ts chord rule at the blade's radius, about 0.143 rad); biscuitLens(b, s, 'judged' | 'drawn') THE ONE reader of a biscuit
│   │                     slot's curved shape (BiscuitLens {near, far, mouth}; ONE sampling, an even count so a sample falls on the middle; judged = circumscribed, drawn = inscribed);
│   │                     slotHull / slotPlanes return the JUDGED lens for a biscuit slot (the deciders' view, via lensPlanesOf); slotVoid(b, s) what a section cap cuts out (the DRAWN lens
│   │                     for a biscuit slot, else slotPlanes and the prism's corners); miterSlotLines' biscuit branch (the mouth, and the DRAWN arc on each v-wall; no floor lines);
│   │                     miterFacePoint(b, end, u, v) (THE long-point reading of a point on a miter face: its distance from the LONG POINT along the slope
│   │                     and its coordinate across; holeText's miterFacePlace and biscuitPlace both read it, fu 824 D / 831 B); biscuitPlace(b, s) (copy review
│   │                     fu 831, numbers only, replacing R16's biscuitFence: a biscuit slot's `along` and `across` settings, every distance to its CENTRE, along the
│   │                     slope from the long point, the other way from a named side (a frame miter's NEARER thickness side, a case miter's own stationFrom side of
│   │                     the width); `across` null centred to 1e-9; biscuitText's lines print it, splineText's miterSlotCutLines groups by `across` exactly);
│   │                     tests miterSlots.biscuit / .biscuitFaults / .biscuitLines .test.ts, section.biscuit.test.ts
│   │                     lensVolume (fu 835: a lens's `near` area × the kerf; weight reads the DRAWN lens);
│   │                     THE LENS CORE (butt biscuits, inv 70; the miter readers pinned bit for bit by miterSlots.lensIdentity.test.ts and its snapshot): lensOn(f,
│   │                     mouth, long, depth, kind) (biscuitLens' body moved verbatim, over any SlotFace; biscuitLens is now its thin miter entry point),
│   │                     lensHullOf / lensPlanesOf / lensVoidOf (slotHull's, slotPlanes' and slotVoid's biscuit bodies), lensLines(l, mouth) (the mouth and the
│   │                     two wall arcs), mouthOn(f, a0, long, b0, short) (THE stopped-mouth builder: slotPrism's stopped branch and faceSlotPrism)
│   ├── miterSlotFaults.ts THE miter slot fault decider (inv 68), apart from miterSlots.ts (it reads mortises, holes and the joint zones,
│   │                     which reach frames.ts, which imports miterSlots.ts): miterSlotFaults (CONSERVATIVE, every plane at HOLE_EPS: size, no-miter, off-face,
│   │                     breaks-out — a floor corner on a box face included (floorBreaksBox; a THROUGH slot's on a width face exempt) —, meets — hulls against bores, mortise pieces and other slots; the prism's box
│   │                     against cut regions (waived for a through slot unless no mouth is left in wood: mouthAreaLeft), joint zones, curves, profiles and bands), addedMiterSlotFaults (THE edit rule: a fault kind the before-self lacked;
│   │                     the store's slotRefusal), miterSlotInStock (the drawing's clean test), throughSlotPieces (a slot's wood as ConvexPieces: the prism minus
│   │                     stockChecks' regions for a through slot, here because stockChecks reaches miterSlots.ts: a cycle there); miterSlots.faults.test.ts, miterSlots.through.test.ts
│   │                     BISCUIT branch (inv 68, gated on `biscuit`): corners read off the JUDGED lens; `size` adds biscuitMisfits (the biscuit's fit and the minor arc); `breaks-out` takes
│   │                     every judged vertex, chord ends included, as a FLOOR vertex (BI-R5); `meets` takes the judged hull and box; a slot without `biscuit` is judged byte for byte as before
│   │                     BUTT BISCUITS (inv 70): slotMeets(b, hull, box, { regions, own, bandTypes, exceptSlot?, exceptKey?, exceptFaceSlot? }) — THE ONE
│   │                     composition of what a slot meets (bores, mortise pieces, miter slots, kerfs gated on hasMiterKeys, face slots gated on hasBiscuitSlots;
│   │                     regions plus dovetail, finger and tenon zones — a round tenon's tenonZone, a RECT tenon's rectTenons' exported clearZone (inv 67's one zone; code review R10); curves and profiles; bandsMeetSide), called by miterSlotFaults, miterKeyFaults and
│   │                     biscuitSlotFaults (the through waiver stays at its caller: regions `[]`); bandsMeetSide(b, own | null, box, bandTypes) (bandsMeet
│   │                     is gone: the miter and kerf `own` is {across: 'length', from: end}, a face slot's its own end or edge, null on a broad face);
│   │                     floorBreaksBox(b, p, through, entry?) — `entry` passed ONLY by the face decider: the face slot's MOUTH PLANE, where only the far face
│   │                     counts as zero skin on that dimension (BB-R5, awaiting the user); finiteSlot and biscuitMisfits exported, typed over a Pick
│   ├── miterKeys.ts      THE miter key kerf (schema 41, inv 69; hole-like, NOT in the bodies), no → units edge: MITER_KEY_FIELDS (inv 40) /
│   │                     miterKeyValues / sameMiterKey / copyMiterKey, MiterKeyFault (the kinds; the decider is miterKeyFaults.ts), miterKeysOf, hasMiterKeys,
│   │                     withMiterKeys (THE canonical form and order: `from` min, `end` min first, then `at`; an empty list REMOVES the key), mirrorMiterKey(s) /
│   │                     lowerMiterKeys (inv 44: flip `end` along length, `from` along `line`); the corner and the prism: keyEdge (THE corner's edge at an end: p0,
│   │                     l, e, w, R, L, from slotMiter / slotFace and the long point), keyPrism (THE ONE reader of a kerf's geometry: the triangle P, Q, S
│   │                     swept along `line`), keyHull (hand-built with S − Q, KM-R3), keyPlanes (sectionCaps' half-spaces: the stock-lying walls pushed, the
│   │                     bottom exact), keyVolume (½·depth²·tan θ·kerf), miterKeyLineSet (inv 16: the end triangles and three run edges, a
│   │                     faulted kerf's clipped; `outside` marks the edges on the outside face), miterKeySignature (a cache key's tail, '' key-free);
│   │                     miterKeys.test.ts, miterKeys.frame / .mirror / .lines tests, treeEdit.miterKeys.test.ts
│   ├── miterKeyFaults.ts THE miter key fault decider (inv 69), apart from miterKeys.ts (SM-R1's cycle reason): miterKeyFaults (CONSERVATIVE,
│   │                     every plane at HOLE_EPS, NO zero-skin rule (C11): size, no-miter, off-face, breaks-out, meets — hulls against bores, mortise pieces,
│   │                     slots and other kerfs; the prism's box against cut regions, joint zones, curves, profiles and bands), addedMiterKeyFaults (THE edit
│   │                     rule: a fault kind the before-self lacked; the store's slotRefusal, gated on hasMiterKeys), miterKeyInStock (the drawing's clean
│   │                     test); miterKeys.faults.test.ts
│   ├── splines.ts        THE spline joint and Spline the miters (splined miters §6–§7, invs 38, 39 (d), 68), numbers only (no → units edge); `allowanceFor(rules, size)` THE stop allowance per size (the wall for FF and H9, fu 848) and `AutoRules.small`:
│   │                     splineJoints (THE recogniser, WORLD: condition 0 both through or neither AND the same `biscuit` (biscuits §6: `splineJoints` = `slotJoints(doc, false)`, `biscuitJoints` = the biscuit pairs of the same matcher, `[]` at once with no biscuit slot; designCheck's `partners` takes both), fault-free, normals opposite to 1e-9, planes and mouth sets
│   │                     within TOUCH both ways, first match, each slot once; `[]` slot-free), splineOf (THE derived spline: long × (depth a + depth b) × kerf,
│   │                     `sa.material ?? part a's`, `through`; a THROUGH blank's long is the OWN-FRAME union `U + max(0,sa,sb) − min(0,sa,sb)` of the
│   │                     `throughShear`s, never world corners, rounded UP to the grid; `throughSplineSpan` the unrounded number, for its test),
│   │                     throughSplineHalves (through pairs only: each part's `throughSlotPieces`, board-local, by flat id, the spline's material),
│   │                     splineFills (pairs whose `sa` stores a material only: each joined slot's filled volume, for weight; then each EMPTY fault-free non-biscuit slot as `material: null`, fu 794; and every FAULT-FREE biscuit slot, miter or FACE, paired or not, as `material: null` at its DRAWN lens's `lensVolume`, fu 835), miterCorners
│   │                     (THE corner finder: refusals in order; MiterCorner.first, the PHYSICAL stops[0] end; its candidate test is cornerCandidates, shared
│   │                     with keyedMiters' keyCorners, each planner's words a CornerWords), SplineFields, splinePlan (THE planner, pure:
│   │                     fields, corners, already-slotted, one row or two (`rowPlaces`, fu 798), Auto depth then stops (stock faces, angle cuts and rect cut regions: regionNeed, SM-R14) then `long`
│   │                     snapped DOWN to the lattice, the decider (a `meets` localised to a run end by halves: splineMeetsAt); splinePlan's optional SplineScope (Spline again, fu 771: only + SplineKept per corner — count, kerf, depth, material, across, through; perCorner null when the corners' counts differ); ACROSS (fu 772: `SplineFields.across`, null/absent centred as before; typed, from the case miter's INSIDE face, side 1 read through world points; acrossPlace refuses a frame corner, a slot off the shared face, a mouth within the wall, or no Auto depth at the place — depthLimit per side); THROUGH: whole equal faces
│   │                     (splineThroughLengths), one slot per side, no stops, a `meets` named by kind (splineThroughMeets); `material` on both slots or
│   │                     neither, a catalog id (SPLINE_MATERIAL_UNKNOWN); storage-target agreement
│   │                     at 1e-9 in ANY order (a multiset, fu 958: sameInAnyOrder), C14, the link post-condition, then the recogniser ASSERTION; those three and the write are the shared oneTargetPerGroup,
│   │                     outsideDefinition, linkSplit, writePlanned, which keyPlan reuses), applySplines (writePlanned: writeBackParts, keepWorld); `definitionCopy` is outsideDefinition's per-part
│   │                     test, exported (THE definition-copy test; joinery's loose-tenon trial reads it, fu 905 r2). The steps
│   │                     Biscuit the miters shares are FACTORED, never copied (biscuits §8.3): findCorners (with the planner's SlotCornerWords), depthLimit,
│   │                     stopNeed / regionNeed over a list of SlotPoints from the slot's end (a spline's prism corners, `boxEnd`; a biscuit's judged lens),
│   │                     cutStops / autoStopNeed (step 4's stops), confirmSlots (step 5: the decider, the planner's fault words; a PlannedEnd's own `kind` wins, Spline again's per-corner kind, fu 771) and finishSlotPlan (steps
│   │                     6–8, the assertion against the planner's recogniser, MITER pairs only, BB-R29); splines.plan / .joints / .refactor (splinePlan's output pinned across the
│   │                     factoring) tests, store.splines.test.ts
│   │                     BUTT BISCUITS (inv 70): biscuitJoints keeps its miter pairs as before (`kind: 'miter'` added) and APPENDS face joints as separate
│   │                     entries (BB-R12) when some part has biscuitSlots; BiscuitPair { kind: 'miter' | 'face'; sa; sb; size } with slot IDS (BB-R11);
│   │                     matchSlots(boards, slots, wantBiscuit) (the pairing loop factored out of slotJoints, one call per kind, its own used sets);
│   │                     faceWorldSlots (each part's fault-free face slots, world mouth and inward normal). Side gains `plain?: true` (a stock face: stopNeed
│   │                     exempts no miter); sideOf and sharedOn exported; cutStops takes optional `extra` regions per side (band strips, C9);
│   │                     splines.plainSide.test.ts, biscuits.faceJoints.test.ts, biscuits.finishAssert.test.ts (finishSlotPlan's miter-pair filter, BB-R29)
│   ├── splineText.ts     THE splined-miter words (→ units): slotFaultSentence (the edit refusal), miterSlotLine(b, s, units, bandTypes) (the bench line:
│   │                     Properties, cut list and part diagram note; a kept fault noted `— check:` through rectTenonText's `checked`, fu 787), miterSlotPropertiesLine (Properties' Miter slots list: a through slot `Through slot <kerf>, <depth> deep`, a picked material named, `— check:` as miterSlotLine), slotFaultNote
│   │                     (the checks' `slot-fault`, `slot k of n` on a many-slot end, fu 779), the planner's refusals and success notes (splinedThroughNote), the panel's labels, the Splines
│   │                     block's heading and row (splineRowLine; a through row adds `, trim flush`), Buying's splinePieceName / splineStockLabel, the Plans key line (miterSlotKeyText; a JOINED corner's line, splinedMiterKeyText: `Splined miter, 2 slots …` / `through slot …`, slot joint callouts); SPLINE_AS_NOW (fu 792, 793, draft, fu 1016)
│   ├── keySolids.ts      A kerf in EASED wood (fu 804): the prism inside the part's bodies: kerfPieces (key halves), kerfWood (weight), kerfLineSet
│   │                     (viewport, Plans), kerfSnaps; clips memoised per shape; pieces carry their inner `seams`, which halfGeometry leaves out; a kerf nothing eases takes miterKeys.ts' path; keySolids.test.ts, chamferedMiters.test.ts (fu 1207 (a), all four joints)
│   ├── slotSolids.ts     A THROUGH slot out of a SHAPED edge (fu 790): slotPieces (spline halves, weight), slotDrawing (viewport and Plans lines, `openings` its outline on a rabbet's faces (fu 791; slotOpenings.test.ts), `exits` for views
│   │                     with no hidden lines), throughSlotSnaps; a slot nothing shaped touches takes miterSlots.ts' path; shapedThroughSlots.test.ts
│   ├── insideBodies.ts   A convex cutter inside a part's bodies, memoised per shape (insideBodies, insidePieces with inner `seams`): keySolids.ts, slotSolids.ts
│   ├── keySlots.ts       Keys and slots on one miter (fu 802): slotBehindKerf (Key the miters' Auto depth), kerfStop and kerfInWay (Spline and
│   │                     Biscuit the miters), leastBeside; intervals on the miter face, never a fault rule
│   ├── keyedMiters.ts    THE key joint and Key the miters (keyed miters §6–§7, invs 38, 39 (d), 69), numbers only (no → units edge): keyJoints
│   │                     (THE recogniser, WORLD: fault-free, kept normals opposite to 1e-9, planes within TOUCH, the four miter-face vertices as sets within
│   │                     TOUCH both ways, first match, each kerf once; a frame-type end may pair with a case-type one; `[]` key-free; the fault-free
│   │                     kerfs through cleanKerfIds, a per-part-id slot cache keyed on everything but position/id/name plus bandTypes, so a drag re-judges
│   │                     no kerf; guard viewport/keysPerf.test.ts, the minimum of 9), keyOf (THE derived key:
│   │                     base ka.depth·tan θa + kb.depth·tan θb (KM-R5) × height ka.depth, each ceilToGrid'd UP, ka.kerf thick, `ka.material ?? part a's`),
│   │                     keyFills (joined pairs whose ka stores a material only: each kerf's keyVolume, for weight via weight.ts jointFills; then each EMPTY fault-free kerf as `material: null`, fu 809), keyHalves (the
│   │                     key drawn as wood: each joined part's kerf prism as a ConvexPiece, board-local, by flat id), keyPlan's optional KeyScope (Key again, fu 806: only + kept kerf/depth/material per corner; none: as before), keyCorners (THE corner finder:
│   │                     splines.ts cornerCandidates WITHOUT the u-parallel refusal, the two corner edges coinciding in the world, the EDGE RUN; a scarf
│   │                     refused, keyScarf), KeyFields, keyPlan (THE planner, pure: fields, corners, already keyed or splined, per corner Count / kerf / gap
│   │                     (C13) / `at` rounded once in a's STORED frame from the run's start (KM-R6; the run-relative rule kept by measurement, fu 811), two rounded near faces on one step refused `keyKerfsCrowded` (fu 812) / Auto depth clear of rect regions (regionDepth; keyCutInTheWay, KM-R7), the
│   │                     decider, oneTargetPerGroup, outsideDefinition, linkSplit, then the keyJoints ASSERTION (counts, then each planned kerf's partner by world centre within TOUCH, fu 868); KeyPlan.perCorner null when the corners'
│   │                     counts differ, KM-R8), applyKeys (splines.ts writePlanned: writeBackParts, keepWorld); keys.joints / .plan / .halves / .cache tests,
│   │                     cutlist.keys.test.ts, store.keys.test.ts, store.miterKeys.test.ts
│   ├── slotJointText.ts  The slotted part's left-alone sentence (fu 970 D2; NO → units edge: it prints no length): slotJointedLeftAlone(part, b),
│   │                     `<part> has <what>, so joinery leaves its size and place alone`, `what` EVERY kind stored, by count (`a spline slot` /
│   │                     `spline slots`, `biscuit slots` (miter and face slots one kind), `key kerfs`), joined `a, b and c` (copy review
│   │                     fu 970); throws on a part with none. Read only by
│   │                     recipes.ts' leftAloneReason, after the box-joint, dovetail and rect-joint sentences (so the skip reason and the
│   │                     pre-call's left-alone line alike)
│   ├── slotJointKeys.ts  THE Plans sheet's slot joint lookup (slot joint callouts spec §3), numbers only (no → units edge): planSlotJoints(doc, container)
│   │                     (fu 678: kind `dowel`, family `hole`, over `dowelPairings`, rows grouped by `face:from`)
│   │                     → (partId, slotId, family: 'slot' | 'key' | 'mortise') => SlotJoint | undefined (`{ kind: spline | miter-biscuit | face-biscuit | key | loose-tenon, slots }`:
│   │                     one part's STORED slot ids of one joint, in the first world copy's order: read as a set). Reads the ONE recognisers (splineJoints, biscuitJoints, keyJoints) on
│   │                     flatDocument, never pairs anything itself; a joint is ONE recogniser entry's slots on one side split by the slot's PLACE (`end`;
│   │                     a face slot's `face:from`), never by partner (a shape-linked rail meets one Shape at both ends: two joints); mapped back through
│   │                     tree.ts storedGroup, joined only when EVERY world copy agrees (kind and slot SET, compared order-insensitively: a mirrored copy re-sorts its face slots), else undefined (planRelations' rule); the
│   │                     family keeps kerf ids (their own scope, inv 33) apart from slot ids; loose-tenon mortises (fu 904) from looseTenonJoints, family
│   │                     `mortise`, place `face:from`; memoised per document (WeakMap); slotJointKeys.test.ts
│   ├── keyText.ts        THE keyed-miter words (→ units; inv 19; copy draft, fu 801): keyFaultSentence (the edit refusal), keyFaultNote (the
│   │                     checks' `key-fault`, `key kerf k of n`), miterKeyLine (the bench line: Properties and the part diagram's note; a kept fault ` — check:`),
│   │                     miterKeyKeyText (the Plans key, `Miter key <kerf>, <depth> deep`), keyedMiterKeyText (a JOINED corner's key, `Keyed miter, 3 keys …`, slot joint callouts), the planner's refusals (keyAlready, aliased as splineAlreadyKeyed,
│   │                     keyAlreadySplined, keyScarf, keyTooShort, keyCutInTheWay, keyFault by kind, …) and success note (keyedNote), the panel's labels,
│   │                     miterKeyCutLines (the cut list's `N keys …` lines, no part name, KM-R10), the Keys block's heading and row (keyRowLine, `cut to a
│   │                     triangle, trim flush`), Buying's keyPieceName / keyPlaneNote / keyStockLabel (KEY_REFUSAL deleted, fu 970: joinery leaves a keyed part alone),
│   │                     keyedAcross (Stretch); KEY_AS_NOW (fu 793, draft, fu 1016)
│   ├── looseTenons.ts    THE loose-tenon joint (loose tenons §5–§6, invs 38, 39 (d), 63, 71; the SEVENTH exception to "holes are ignored"), numbers
│   │                     only (no → units edge), a LIGHT LEAF (mortises, mortiseJoints, rectTenons, snapPoints; never a planner: LT-R3): hasLooseCandidates
│   │                     (THE gate, G5: two different parts each with a blind, step-free mortise; no fault, no geometry), looseTenonJoints (THE recogniser,
│   │                     WORLD through toWorld: candidates blind, step-free, fault-free with the band types and not claimed by mortiseJoints — run only
│   │                     when some part has a built rect tenon, C4 —; antiparallel axes, section edges parallel and sizes equal in either pairing at 1e-9,
│   │                     mouth corners covered both ways within TOUCH, each depth > c; world order, first match, each mortise once keyed by part index AND
│   │                     id; `[]` gated), looseTenonOf (THE derived tenon, unrounded: T = min, W = max of ma's section (LT-R1, Ruling 4), L = da + db − 2c,
│   │                     the material by pairMaterial (fu 900: a pick both halves store alike, `picked`, else part A's; THE reader of Mortise.material)),
│   │                     looseFills (weight's equal-volume swap: each side whose material differs from the tenon's; for weight.ts jointFills; empty
│   │                     without a scan when every part is one material and no mortise stores a material; the cut list passes its joints), looseLockedMortises (part →
│   │                     the mortise ids paired on it OR on any part sharing its storage, Shape users or Definition placements → the partner's display
│   │                     name, the part's own first, with the pair's Domino size and PICKED material, fu 900; ONE scan per document (looseJointsOf); the store gate's and RectTenons' ONE reader), claimedMortises / looseOldMortises (fu 901: a joint's old loose mortises by CONTACT; C6 a stored rect tenon on the end), hasBlindMortise (the gate's per-part test,
│   │                     Viewport's memo), looseTenonHalves (fu 909: each joined mortise's engaged wood, mouth to depth − c (a Domino pair's l / 2, DA-R9), ONE exact convex piece,
│   │                     the tenon's material on both; keyHalves' shape), someLoosePair (the recogniser's exact geometric pre-check before any claim or
│   │                     fault), looseJointsOf (fu 910: looseTenonJoints of a STORED document's flatten, cached per document object in a WeakMap;
│   │                     the per-frame READERS only — the Viewport's halves, looseLockedMortises, Properties' selection weight; planners stay
│   │                     uncached; the array is shared, never mutated); looseTenons.joints / .measure / .halves / .cache tests, viewport/looseHalvesPerf.test.ts
│   ├── dominos.ts        THE Domino catalogue (fu 899, schema 45; DF 700 rows fu 916, schema 46; inv 71; NO → units edge: it prints nothing, and divides by a literal 25.4 as `holes.ts`' `mm` does): DOMINOS (the fourteen sizes, DF 500 then DF 700, in mm, thickness × width × length, each with its `machine`, private), dominoMachine (the Tenon select's group), DOMINO_SIZES (the loader's gate, DERIVED from DOMINOS' keys in table order, so a new size cannot miss it), dominoDims (inches); `looseTenons.ts` dominoOf is THE decision which pairs are Dominos; dominos.test, dominoLoad.test
│   ├── miterAgain.ts     Spline again + Key again (fu 771, 806; spec 2026-12-10 cam-support-again-actions §4; its own module: biscuits.ts imports splines.ts),
│   │                     numbers only: KEEP (fu 792, 793: a unique symbol, the As now of Material, distinct from null = Same as the part and from any id),
│   │                     splineAgainPlan(doc, ids, SplineAgainFields: Count null keeps each corner's count, per row; `rows` null keeps its rows (fu 798), a change derives a case corner's depth again; `through` null keeps each corner's kind, a boolean
│   │                     CONVERTS it (through → stopped on Count Auto: 1); `material` KEEP keeps, null takes it off, an id sets it) and keyAgainPlan(doc, ids,
│   │                     KeyAgainFields: `material` likewise):
│   │                     the finder (findCorners / keyCorners), the corners whose ends hold the kind, C9 (sharedOutsideSelection, the kind's own
│   │                     words), stripPerGroup with withMiterSlots / withMiterKeys, the planner on the trial through its scope (SplineScope / KeyScope:
│   │                     only + kept, the KEPT values where the field is Auto: kerf, depth; material only on KEEP; splines also count, the place across
│   │                     (keptAcross: null on a frame corner or a centred slot) and the through flag only on `through: null`), assertCovers; Remove splines / Remove keys (R3):
│   │                     removeSplinesPlan / removeKeysPlan (one private walk, removeDrop: every SPLINE slot (never a biscuit slot) or kerf on a selected
│   │                     part plus each one's partner from splineJoints / keyJoints, NO finder; nothing → SPLINE_/KEY_REMOVE_NOTHING; C9 over every part
│   │                     written; stripPerGroup; biscuits' RemovePlan, written by writePlanned), removableSplineCount / removableKeyCount (the SAME walk:
│   │                     the panels' number); store removeSplines / removeKeys; miterAgain tests
│   ├── looseAgain.ts     Loose tenon the joints again + Remove loose tenons (fu 901, inv 71; its own module so looseTenons.ts stays a leaf), numbers
│   │                     only: fu 957: with Rows Auto, Again passes `faceRuleFor` (its answer is `faceOffset` of the joint's OWN recognised stored halves, all of the contact's old mortises when none is recognised, against the planner's centred ones), so a joint stored centred is re-planned centred, as master; looseAgainPlan (biscuits' fixed point over looseTenonPlan's only/thicknessFor; refusals before planning:
│   │                     nothing, one mortise in two joints, shared storage; fu 941: the union over linked parts, every user of a touched
│   │                     Shape stripped (withoutMortises), the CLOSURE over kept joints' stored mortises (only a kept joint with a recognised pair of its own holds, fu 968; `LOOSE_AGAIN_KEPT` only on one, fu 964 (a)), the OUTCOME guard (outside loose
│   │                     halves and cut-tenon claims keep an exact twin, sameMortise), linkSplit on the original, extra vs the pairs before),
│   │                     removeLoosePlan / applyRemoveLoose (recognised pairs touching the
│   │                     selection + contact candidates; no refusing finder), looseJointsInSelection (the panel's visibility count); looseAgain tests
│   ├── looseTenonPlan.ts Loose tenon the joints (loose tenons §7, inv 71; its OWN module, LT-R3, Ruling 6, so looseTenons.ts stays a leaf; the
│   │                     corner rule's Domino STAGGER, fu 932 M3: staggerOf / dominoSkip in step 7, LooseOpts.noStagger; fu 947: shopStagger, the ONE gate and tier search (stagger, or narrow later / both joints) for a typed-2 shop-made square corner, in step 7's pairs judgement and clause (b) past a stored mortise; fu 949: its gate 1 widened to every later joint not Auto-doubled this pass (single rows), gate 1b for a joint not typed 2 (c10RetryJoints, the ONE C10 retry set, shared with the step 7–8 loop's retry pushes; c10Retries), the single-row no-room causes and the readmit carry; fu 950: squareOrHeadOn, the ONE square-or-head-on test, at shopStagger's planned pair and clause (b)'s stored mortises; fu 948: `staggerProbe` tells a TILTED blocker from no room (the skip's cause, `LooseNoRoom`), `storedJointName` names a stored joint end part first; fu 951: the face rule (faceRuled) widened to typed-2 shop-made entries on Shape users, faceDir the ONE direction home (shop-made DOWN a vertical run), linkedSets / setWidth one width per linked set before it (closed form: at() per-member parity, tests (i)–(iii), stored and tilted blockers, pending sets coupled), fixedWidth (joint → width, read at corners()' reset, boundsOf and the face rule), centred (a set no width passes (i) and (ii); fu 955: one failing only (iii) takes its fallback widths; fu 954: the search starts at the widest member), keepsSpare / sparePicks (fu 940's match, factored; a joint re-using spares joins no set), definitionShared (definition copies join no set); fu 959: twin classes (classOf, one stored contact of a copied part, never a Shape's users) and partTwin, the settle-time twin skip (looseCopySkip); fu 957: LooseOpts.faceRuleFor(j, centred) (asked on the stripped trial, once per joint per pass, ONLY of shop-made joints with an entry on a Shape user's thickness face; any other joint and every Domino gets undefined) and `faceOffset` (EXPORTED; THE one measure: per side the MEAN stored station along the run against the MEAN centred station x0, within 1e-9; a side with no stored mortises never counts as offset, one with stored mortises but no centred one always does); a joint the answer calls centred (`asStored`) is not face-ruled and joins no linked set; staggerProbe and runOn read a Shape target through targetOf / mOn; fu 938: steps 7–9 by
│   │                     STORAGE TARGET, a Shape's users one target on a representative — targetOf / targetBoard / mOn / uniq — the union
│   │                     written to every user, Again's too since fu 941; fu 942 I2: step 7's setBy / blamed, and looseTenonPlan keeps the better of
│   │                     planRetried(…, false) and (…, true) when a Shape user is selected and anything skipped), numbers
│   │                     only (its sentences looseTenonText.ts'): LooseFields (null = Auto), LOOSE_COUNT_MAX (24, read by the panel), looseTenonPlan (THE
│   │                     planner, pure: LOOSE_COUNT / LOOSE_NO_JOINT; openLinkedEnd (fu 849: no open mortise in a linked part's end); biscuits.ts buttJoints and besideSplices (fu 849) shared, its lean refusal re-said as looseLeaning and any
│   │                     other refusal THROWN (fu 908); per joint already loose-tenoned (before faceBlocked, imported from biscuits.ts), faceBlocked, too
│   │                     thin (Auto T the largest of the list ≤ across/3, else the smallest whose walls fit), too shallow (h per side), the stops (cutStops,
│   │                     autoStopNeed over the mortise prism, band strips, the margin; looseInTheWay), too short (N, W); stations symmetricRound'd in
│   │                     A's STORED frame, B from the same world distance (worldMortise0: canonical flags under a mirror, storedMortiseForm); then the
│   │                     corner rule (two planned mortises meeting only each other, square: each shortened to clear the other's original prism by
│   │                     TOUCH, else the later joint skips, re-run from the unshortened depths after a skip, LT-R15) and every planned mortise
│   │                     confirmed by mortiseFaults plus each existing slot, kerf, face slot, rect and round tenon by its own decider (an ADDED fault
│   │                     named by feature and kind, LT-R7), until none faults; oneTargetPerGroup / outsideDefinition / writePlanned / linkSplit from
│   │                     splines.ts; the looseTenonJoints ASSERTION by both world mouth centres within TOUCH), applyLooseTenons (writePlanned: ONE
│   │                     document); looseTenons.plan / looseTenonPlan.assert tests, looseTenons.cornerStagger / looseTenons.linkedCornerStagger (fu 951: the matrix, master's
│   │                     snapshots, two actions, Again, definition copies, the KNOWN GAP), looseTenons.turnedCopy (fu 958: a turned definition copy, step 9 in any order; fu 959's KNOWN GAP), looseTenons.singleRowTiers (fu 949, 950: gates 1, 1b and 2, the 1" leg table and the 3/4" divider, typed Width, clause (b) head-on, master's plans for Auto-doubled and linked tables, the readers Again, Add apron and Fit; the readmit carry an it.todo, fu 963) tests, store.looseTenons.test.ts
│   ├── looseTenonText.ts THE loose-tenon words (→ units; inv 19; copy draft, fu 674, review fu 906; the Domino words, fu 899, reviewed fu 915, 919, 920: dominoName, dominoTypeName, the skips dominoTooThin / dominoAcrossTooThin / dominoTooShort / dominoTooShortFor / dominoWouldMeet / dominoReusedMeet / dominoReusedMeetStored (fu 940, reviewed fu 944) / looseMeetsDomino, looseNoRoomToStagger / looseNoRoomPastStored (fu 947, copy review fu 948: the cause by `LooseNoRoom`; fu 949 adds the single-row causes 'single', 'single-width' and { shared, single }, copy review owed fu 960), the readers' DOMINO_JOINTS_HOLDER, DOMINO_TYPE_NOTE, dominoKeyText, the Properties rows, DOMINO_MORTISE_LOCKED, the Tenon select's labels and DF 500 / DF 700 groups): the cut list's Loose tenons block heading
│   │                     (LOOSE_TENONS_HEADING) and row (looseTenonRowLine, `N × <length> × <width> × <thickness>, <material>, loose tenons`,
│   │                     the length printed UP at the display tick), Buying's looseTenonPieceName / looseTenonStockLabel (a loose tenon is long
│   │                     grain, so its planing note is the parts' plain one); the planner's whole-action refusals (LOOSE_NO_JOINT, LOOSE_COUNT,
│   │                     looseLeaning, looseOutsideDefinition, looseLinkedDisagree, looseLinkSplit), its skip reasons (looseTooThin, looseTooShallow,
│   │                     looseTooShort, looseAlreadyJoined, looseDifferentMortise (fu 940, reviewed fu 944), looseWouldMeet, looseInTheWay, looseFaultReason by kind, looseFeatureFaultReason by
│   │                     LooseFeature and kind) and success note (looseTenonedNote); the panel's heading, button, field labels, LOOSE_PARSE_LENGTH and
│   │                     looseJointsCount; Properties' paired row (looseMortiseRow, `for a loose tenon into <partner>`) and the store's
│   │                     LOOSE_MORTISE_LOCKED; the Plans key's joint line (looseTenonKeyText, `Loose tenon, <n> mortise(s) <T> × <W>, <depth> deep`,
│   │                     fu 904, copy reviewed fu 912); Again and Remove's words (looseAgainNote with the extra tail, LOOSE_AGAIN_KEPT, looseAgainShared,
│   │                     looseAgainLinked, the fu 941 keeps looseAgainSharesJoint / looseAgainSharesKept / looseAgainSharesTenon, reviewed fu 945)
│   ├── looseTenonFixtures.ts TEST-ONLY (never import it from a module): doorFrame / plainDoorFrame (the loose-tenoned and the plain door
│   │                     frame), rawPair, withMortisePatch / withBoardPatch, looseCarcase (with or without the 1/2" divider), gluedTop, plumbTable
│   │                     (plain aprons, flush or centred)
│   ├── wedges.ts         THE wedge blank (fu 751, wedge pieces spec; derived, but for fu 1053's stored pick: a tenon's `wedgeMaterial` and Fu 1099 (b): `hasWedges` and `wedgesOf` read BUILT wedged ROUND tenons too (`wedgedRoundTenons`): one wedge, as wide as the tenon at the kerf bottom; `unwedged` stays rect-only (a round twin would build by another path; its kerf wood is `roundKerfWood`).
│   │                     `wedgeFat`, schema 56, read here and nowhere else for the blank; NO → units edge: it prints nothing): Wedge
│   │                     (length, width, thickness = the fat end, material), hasWedges (a BUILT wedged rect tenon: builtRectTenons, `wedges`
│   │                     set; a faulted tenon draws no kerfs and gets no wedges), wedgesOf (every board of the FLAT document, hidden parts and
│   │                     Definition copies too, inv 43; one entry per wedge: length ceilToGrid(wedgeDepth + WEDGE_DRIVE 1/2") UP, width the
│   │                     tenon's thickness exact, fat end the typed `wedgeFat` else max(3 × kerf, 3/16"), the picked `wedgeMaterial` else the part's material),
│   │                     unwedged (optional `only`: one tenon's twin, for its wood; strips all five wedge keys) (the twin with every built
│   │                     wedged tenon's wedge keys stripped: weight.ts wedgeFills reads its wood); cutlist.wedges.test.ts, purchase.wedges.test.ts,
│   │                     weight.test.ts
│   ├── wedgeText.ts      THE wedge words (→ units; inv 19; copy draft, fu 751, review fu 1054): WEDGES_HEADING (the cut list's Wedges block,
│   │                     read by panels/CutList.tsx), wedgeRowLine (`N × <length> × <width> × <fat end>, <material>, cut to a wedge, trim
│   │                     flush`, every size ceilToTick'd UP: a blank never reads short), wedgePieceName (`Wedges, row N`), wedgeStockLabel
│   │                     (`<material> — <T> wedges`), wedgePlaneNote (Buying's planing note, said once per row)
│   ├── pegs.ts           THE drawbore peg blank (fu 1057, drawbore pegs spec; derived, nothing stored; NO → units edge: it prints nothing, only
│   │                     the type-only `Units`): Peg (length, section, diameter, material), PEG_DRIVE (1": the allowance over a bore's depth),
│   │                     PEG_OVER (1/16": the square section over the bore's diameter), hasPins (a board with a pinned mortise: the gate),
│   │                     pegsOf (every board of the FLAT document, hidden parts and Definition copies too, inv 43; one entry per bore of each
│   │                     `drawbore(...).state === 'drawbored'` joint, in `mortiseJoints` order: length ceilToGrid(bore depth + PEG_DRIVE) UP,
│   │                     the mortise's picked `pegMaterial`, else the mortised part's material (fu 1067); a half, misaligned or unpinned joint gives
│   │                     none); fu 1108: then one per `tenonJoints` member whose `roundPin` state is pinned or drawbored (a round pin has a
│   │                     draw-0 state): ceilToGrid(socket bore depth + PEG_DRIVE), the row's `pegMaterial` else the socketed part's material;
│   │                     hasPins also counts a socket-pinned row; cutlist.pegs.test.ts, purchase.pegs.test.ts, pegWood.test.ts, roundPegs.count.test.ts
│   ├── plugs.ts          THE plug blank (fu 573, plugs spec; derived, nothing counted stored; NO → units edge): Plug (diameter, length,
│   │                     material), PLUG_PROUD (1/8": how far it stands proud before trimming), hasPlugs (the cut list's gate), plugsOf (every
│   │                     board of the FLAT document, hidden parts and Definition copies too, inv 43; one per hole of each `plug: true`
│   │                     counterbore row: the counterbore's diameter, ceilToGrid(headDepth + PLUG_PROUD) UP, the row's `plugMaterial` (fu 1084) else the part's material; then, fu 1087, one per hole of a row's `exitPlug` from the exit counterbore); plugs.test.ts
│   ├── plugText.ts       THE plug words (→ units; inv 19; approved with the spec 2026-12-15): PLUGS_HEADING, plugRowLine (`N × <D> dia × <L>
│   │                     long, <material>, cut with a <D> plug cutter; glue in with the grain matched, trim flush`, the length ceilToTick'd UP),
│   │                     plugSheetNote (fu 1097: `<sheet> is a sheet, not solid wood: pick a solid wood for the plugs.`, read by panels/Holes.tsx)
│   ├── pegText.ts        THE peg words (→ units; inv 19; fu 1057, words approved in the copy review fu 1068): PEGS_HEADING (the cut list's Pegs block,
│   │                     read by panels/CutList.tsx), pegRowLine (`N × <length> × <section> × <section>, <material>, drive through a <D> dowel plate,
│   │                     point one end`, length and section ceilToTick'd UP, the diameter exact), pegPieceName (`Pegs, row N`), pegStockLabel
│   │                     (`<material> — <T> pegs`), pegPlaneNote (Buying's planing note, said once per row)
│   ├── dowelledMiters.ts Dowel the miters (dowelled miters §7, invs 50, 66; fu 680): dowelCorners (THE corner finder: splines.ts cornerCandidates with
│   │                     Key the miters' two changes, the u axes need not be parallel, a collinear scarf refused (dowelScarf); a leaning part, a compound or offset
│   │                     miter, differing ratios, a miter past 45° refused), DowelFields, dowelLayout (the Auto Count / Diameter / Depth rules, EVEN spacing or
│   │                     PACKED on a frame miter, positions rounded once from the run's PHYSICAL first end (DM-R5), v the deepest row inside the skin range;
│   │                     dowelTooThin / dowelTooMany), dowelRowAt (THE row builder, DM-R1: a single-hole row square to the miter face, its station and inset the
│   │                     axis back-projected onto the end plane and chosen ≥ 0, the flags by sideAt), dowelPlan (THE planner, pure: fields, corners, already
│   │                     dowelled / splined / keyed, per-corner layout, rows, holeFaults (camPairs false), every face slot on the trial parts (faceSlotJointRefusal,
│   │                     fu 858), oneTargetPerGroup, outsideDefinition, linkSplit,
│   │                     then the dowelJoints ASSERTION), applyDowels (splines.ts writePlanned: writeBackParts, keepWorld); dowels.corners / .layout / .plan /
│   │                     .assert tests, dowels.faceBiscuits.test.ts (fu 858, and the other miter planners pinned), store/dowelMiters.test.ts;
│   │                     fu 818: dowelPlan(doc, ids, f, scope?) (DowelScope, private: `only` applied right after the finder, before the already checks;
│   │                     `kept` merged over the fields per corner; no scope: byte for byte as before), DowelKept (a corner's kept count / diameter / depth),
│   │                     dowelDepthGrid(units) (the grid Auto depths are stored on: 16 per inch, or 25.4 for whole mm); fu 819: DowelFields.each (each dowel
│   │                     as deep as its own place allows, DowelLayout.depths; DowelPlan.span the least and most), dowels.depths.test.ts
│   ├── dowelAgain.ts     Dowel again + Remove dowels (fu 818, inv 66; spec 2026-12-10 again-edits-and-dowels §B; its own module, as miterAgain.ts),
│   │                     numbers only (no → units edge): dowelEndRows(b, end) (an end's dowel rows: dowelRow, `length` face from that end, entryWoodDepth
│   │                     defined), dowelAgainPlan(doc, ids, DowelFields) (dowelCorners; no corner at all → DOWEL_AGAIN_NO_CORNER, or DOWEL_AGAIN_APRON when a selected part is an apron (aprons' apronOf, fu 1016 (e)); the dowelled corners, else DOWEL_AGAIN_NOTHING; C9
│   │                     (sharedOutsideSelection, dowelAgainLinked); stripPerGroup; dowelPlan on the trial through its scope, the KEPT values where a field is
│   │                     Auto: diameter, depth (entryWoodDepth snapped onto dowelDepthGrid only within EPS), count (only within DOWEL_COUNT_MIN..MAX);
│   │                     assertCovers), removeDowelsPlan(doc, ids) (one private walk, removeDrop: both rows of every dowelPairings pair touching the
│   │                     selection plus each unpaired dowelEndRows row on a selected part, never a face bore, cam or headed row; nothing →
│   │                     DOWEL_REMOVE_NOTHING; C9 over every part written; then every world part of a taken part's storage group, with the group's union
│   │                     of row ids; stripPerGroup; the linkSplit post-condition, dowelLinkSplit; biscuits' RemovePlan, written by writePlanned),
│   │                     removableDowelCount (the SAME walk, nothing written: the panel's number); store dowelMitersAgain / removeDowels; dowelAgain tests
│   ├── dowelText.ts      THE dowel-miter words (→ units; inv 19; copy draft, fu 824): the planner's refusals (dowelLeaning, dowelCompound, dowelOffset,
│   │                     (fu 677: also DOWEL_JOINTS_HOLDER, DOWEL_TYPE_NOTE and dowelTypeName, the dowel hardware words; drafts, fu 1008)
│   │                     dowelRatios, dowelScarf, dowelSteep, dowelAlready / Splined / Keyed, dowelTooThin, dowelTooMany, dowelLinkedDisagree, dowelLinkSplit,
│   │                     dowelOutsideDefinition, dowelFault by kind), the success note (dowelDone), the panel's heading, button and field labels;
│   │                     fu 818 words (copy review fu 1016, decided): DOWEL_AGAIN_BUTTON, DOWEL_AGAIN_NOTHING, DOWEL_AGAIN_NO_CORNER, DOWEL_AGAIN_APRON, dowelAgainLinked, DOWEL_REMOVE_BUTTON,
│   │                     DOWEL_REMOVE_NOTHING, dowelHolesCount, dowelsRemovedNote
│   ├── dowelledMiterFixtures.ts TEST-ONLY (never import it from a module): frameMiterPart / caseMiterPart (a mitered part of either corner kind), squareToMiterRow
│   │                     (the independent oracle of dowelRowAt, DM-R1), and the cases of the square-bore identity snapshot (cutEntrySquare.snapshot.json, G4)
│   ├── biscuits.ts       Biscuit the miters (biscuits §8, invs 41, 45, 46, 68), numbers only (no → units edge): BiscuitFields, autoBiscuitCount
│   │                     (round(run / 4"), 1..8, reduced until the PLANNED gap run/N − long ≥ 1/4", 6 mm: ruling R11; every planner also tests the gaps between the stations it WRITES, writtenGapsHold over startsOf (miters) or fromsOf (butt), fu 842: Auto drops a biscuit, a typed Count refuses or skips), biscuitPlan (THE planner, pure:
│   │                     Count; splines.ts findCorners with biscuit words; already biscuited / splined / keyed / dowelled, in that order; ONE size per
│   │                     action, the largest that fits EVERY corner (R10); across: centred, or the least slide (depthLimit's wall, the mouth one wall
│   │                     inside the edge) rounded as the distance FROM THE EDGE IT SLIDES TOWARD to the nearest step keeping both walls, else the step the other way (R9, R13: one fence setting, never a's
│   │                     stored frame); Auto stops over the JUDGED lens's vertices (biscuitLens, cutStops, autoStopNeed); stations rounded once in a's
│   │                     stored frame (KM-R6); confirmSlots, finishSlotPlan against biscuitJoints; the hardware type reused when one is marked with the
│   │                     size, else `#<size> biscuits` pack 100 through uniqueName), applyBiscuits (writePlanned plus the new type: one document, one
│   │                     undo); biscuits.plan.test.ts, store.biscuits.test.ts. Its sentences are biscuitText.ts' (which also gives Spline, Key and Dowel
│   │                     the miters their `already biscuited` refusal, checked before their slot test)
│   │                     DOUBLED ROWS (spec 2026-11-11, invs 68, 70): Rows Auto/1/2 on biscuitPlan and buttBiscuitPlan; the miter planner's acrossBand, acrossY0 and
│   │                     stockAcross (a row's centre at q0 + c and q1 - c, one run and one set of stations from the larger stops, the Count per row), buttLayout(doc, j,
│   │                     size, rows) with rows labelled by WORLD position, buttPickSmall (the FF/H9 tail names only the sizes that fit, never on a typed Rows 2);
│   │                     PlanScope.rowsFor (Again keeps rows: side 0's old slots, else side 1's); finishSlotPlan and the butt assertion check each slot against ITS partner
│   │                     by world mouth centre (C9, splines.ts slotMouthCentres; not keyPlan, fu 868); on Rows Auto a typed Count that two rows' stops leave no room for takes one row
│   │                     BISCUIT AGAIN / REMOVE (spec 2026-11-10, invs 68, 70): PlanScope, biscuitAgainPlan, buttAgainPlan (re-plan the biscuited joints on a trial
│   │                     with their old slots removed; a skipped butt joint keeps its slots by a fixed point), removeBiscuitsPlan / applyRemoveBiscuits (the ONE remover,
│   │                     partners taken whole, types kept), removableBiscuitCount (the same walk, removeDrop, count only: no slot list written; the panels' number,
│   │                     off the drag path), sharedOutsideSelection (C9); store biscuitMitersAgain / biscuitButtsAgain / removeBiscuits; the panels' buttons
│   │                     read a selected part's slots (BiscuitMiters.tsx, BiscuitJoints.tsx; the count only while one is held); tests biscuits.again / biscuits.remove / store.biscuitAgain / panels/BiscuitAgain / panels/BiscuitRemoveCount
│   │                     BISCUIT THE JOINTS (butt biscuits §8, inv 70): ButtKind, FaceSide (Side & { plain, face, from, along }, R-P2), ButtJoint, ButtPlan;
│   │                     buttJoints (faceContacts among the selection, classed by axisDimensions; the whole-end rule within TOUCH, end to end by either part's, fu 849, biscuits.endToEnd.test.ts; THIN_PANEL on EITHER part of an edge ↔ face, BB-R25; a leaning
│   │                     part refuses), worldFaceSlot0 (worldSlot0's face analogue: flag flips, station rounded in a's stored frame), buttBiscuitPlan (THE
│   │                     planner, pure: skips named in order (already biscuited, shaped, joined, an edging on the face; too thin, too narrow, in the way, too
│   │                     short; a planned decider fault, BB-R17, re-judged in a loop; too narrow and too thin pass their numbers, fu 847 C: the run floored to
│   │                     the grid, the need `long` + the two stops USED (or `depth + wall`, `short + 2 × wall`) through splines.ts' ceilToGrid), Auto size per joint (C3), centred across exactly, Auto count over the
│   │                     span between the stops (BB-R18), oneTargetPerGroup / outsideDefinition / linkSplit / writePlanned reused, the assertion against
│   │                     biscuitJoints face pairs by id set, each planned slot's partner by world mouth centre (C9), the marked types through uniqueName (BB-R14)), applyButtBiscuits (one document, one undo);
│   │                     biscuits.butt.test.ts, store.buttBiscuits.test.ts. buttJoints and faceBlocked (the contact's one-wall probe, EXPORTED for
│   │                     looseTenonPlan.ts, fu 674, LT-R5) are Loose tenon the joints' finder too, unchanged
│   │                     BISCUIT AGAIN'S SEAMS (fu 836/852, Task 1): PlanScope ({ only, sizeFor? } over the joint's two world ids in the finder's
│   │                     order), the optional last argument of BOTH planners, applied right after the finder and BEFORE the "already" checks; sizeFor
│   │                     wins over the typed Size (null falls back), the miter planner's kept corners must agree (BISCUIT_AGAIN_MIXED); no scope is byte
│   │                     for byte as before. faceSlotsInContact (faceBlocked's first clause, the ONE "biscuited contact" test); sharedOutsideSelection
│   │                     (a written world part's Shape users or storageKey copies not selected, by flatDocument names: C9); biscuits.restrict.test.ts
│   │                     BISCUIT AGAIN (fu 836/852, Task 2): biscuitAgainPlan / buttAgainPlan (pure; the finder, the BISCUITED joints (a biscuit miter
│   │                     slot at either end; faceSlotsInContact on either side), BISCUIT_AGAIN_NOTHING, the C9 refusal (biscuitAgainLinked), the trial
│   │                     without the old slots (withoutSlots: the ONE writers per STORAGE GROUP, writePlanned; storageGroupOf the ONE group key, fu 941), the planner restricted to them, sizeFor
│   │                     ONLY on Auto (each joint's kept size, the LARGEST of its old slots, C1); butt: the FIXED POINT (a skipped joint's old slots
│   │                     put back, re-planned until nothing more skips; BISCUIT_AGAIN_KEPT on each kept joint's reason); parts are full boards relative
│   │                     to the ORIGINAL (asserted), so applyBiscuits / applyButtBiscuits write removal and plan in one document); biscuits.again.test.ts
│   ├── biscuitFixtures.ts TEST-ONLY (never import it from a module): `biscuitFrame(size)`, the four-corner frame with a centred fault-free biscuit slot per end (hardware.biscuits.test.ts, MaterialsDialog.test.tsx).
│   ├── biscuitModel.ts   THE biscuit size table (biscuits spec §1; imports only types, so miterSlots.ts and document.ts read it without a cycle): BISCUIT_SIZES (every valid size, largest first: `20 10 0 H9 FF`; schema 44) SMALL_BISCUIT_SIZES (`H9 FF`) and autoBiscuitSizes(small) (Auto's walk: `20 10 0`, then the small sizes ticked as the shop's, fu 860),
│   │                     BLADE_RADIUS (50 mm, inches; the arc-step constant only), biscuitSpec(size) (L, W, T, depth, the row's own blade radius `r` and kerf, and `long` = that blade's chord at that depth; inches; the three standard rows bit for bit as before), isBiscuitSlot (THE predicate:
│   │                     `biscuit` present), biscuitArcRadius (derived, never stored); biscuitModel.test.ts
│   ├── biscuitRows.ts    The two-row numbers of doubled biscuits (fu 833, 851; invs 68, 70), numbers only, imports only the document type: RowCount (biscuits: 1 | 2 | 3, fu 864), RowsField
│   │                     (1 | 2 | null for Auto), rowConsts(units) (WEB 1/8" or 3 mm; thick 1 1/2" or 38 mm), rowDistance (the grid step `c` inside the
│   │                     interval nearest `target`, default w/3 (doubled loose tenons, fu 902, pass w/3 − T/6: equal wall and web), passing over steps `ok` refuses (fu 798: splines, for depth), the lower on a tie, null when none), webBound, rowsNeed (the least width that fits two rows, or three), rowsKept
│   │                     (Again's read of a joint's old rows: 2 at two or more distinct across places, else 1), rowsNote (fu 863: the hardware line's `2 rows of 4 in each of 2 joints`, by `printedRows`), acrossPlace(inset, from, short, V) (THE slot's offset from its across
│   │                     min side, V passed in: both Again planners and the Plans key), printedRows (2 only for exactly two places holding equal counts: whether
│   │                     a rows split may be PRINTED, slot joint callouts §4.2); `most` 3 on rowsKept, printedRows and rowsNote: biscuits' third row (fu 864);
│   │                     biscuitRows.test.ts, store/store.threeRows.test.ts
│   ├── biscuitSlots.ts   THE face biscuit slot (butt biscuits, schema 43, inv 70; hole-like, NOT in the bodies), numbers only (no → units edge).
│   │                     Imports only types, geometry.ts, miterSlots.ts (the lens core, SlotFace) and leaf helpers; never a *Faults module (BB-R1: the deciders
│   │                     import it). BISCUIT_SLOT_FIELDS (inv 40) / biscuitSlotValues (-0 told apart) / sameBiscuitSlot / copyBiscuitSlot (built in the declared
│   │                     order), biscuitSlotsOf, hasBiscuitSlots (THE gate, G5), acrossDim, withBiscuitSlots (THE canonical order, SIZE-INDEPENDENT, BB-R3: face
│   │                     rank, from, along rank, alongFrom, station, then the rest; keeps the objects, BB-R4; an empty list REMOVES the key), mirrorBiscuitSlot(s)
│   │                     / lowerBiscuitSlots (inv 44: from when face = d, alongFrom when along = d, acrossFrom when the third dimension = d), biscuitSlotSignature
│   │                     (the cache keys' tail, '' face-slot-free); THE face frame stockFace(b, face, from, along) (u, v, n inward, o, U, V; exact 0/±1, from
│   │                     literals), faceSlotFace, faceSlotPrism (mouthOn, floor at depth along n), faceBiscuitLens (lensOn over stockFace), faceSlotHull /
│   │                     faceSlotPlanes (JUDGED), faceSlotVoid (DRAWN), faceSlotLines(b, s, clean, _regions) (lensLines; clipped to the stock when not clean;
│   │                     `_regions` unused, the brief's call shape), faceSlotPlace(b, s) (numbers only: along from alongFrom, across null when centred to 1e-9
│   │                     else from the nearer side, every distance to the CENTRE; BB-R7), faceSlotsAtEnd(b, end, dim = 'length') (a slot ON that end's face;
│   │                     BB-R22, narrowed by fu 857), rebaseBiscuitSlots(ss, d, end, amount) (resizeEnd's re-anchor, rebaseMortises' rule) / storableBiscuitSlot
│   │                     (the loader's station, inset ≥ 0); biscuitSlots.test.ts, .lens / .lines / .rebase tests,
│   │                     links.biscuitSlots.test.ts, document.v43.test.ts
│   ├── biscuitSlotFaults.ts THE face biscuit slot fault decider (inv 70), apart from biscuitSlots.ts (R-P1): biscuitSlotFaults(b, s, bandTypes?)
│   │                     (CONSERVATIVE, every plane at HOLE_EPS, in order size, off-face (the face rectangle only, BB-R6), breaks-out (every judged vertex a FLOOR
│   │                     vertex, the entry face the mouth plane, BB-R5), meets (slotMeets, self-excluded by id)); every term imported from miterSlotFaults.ts, none
│   │                     copied; addedBiscuitSlotFaults (THE edit rule: a fault kind the before-self lacked; the store's slotRefusal, after the miter slots and
│   │                     before the kerfs), biscuitSlotInStock (the drawing's clean test), faceSlotJointRefusal(before, parts, bandTypes, nameOf, joint) (the
│   │                     dovetail, box-joint and Dowel the miters planners' TRIAL-part check, BB-R24, fu 858: an added `meets` worded as the joint cutting the slot; reports the first
│   │                     added fault in map order); biscuitSlotFaults.test.ts, store.biscuitSlots.test.ts
│   ├── biscuitText.ts    THE biscuit words (inv 19; `FACE_NOUN`, a dimension's face word, exported since fu 503 for the corner joints' end sentences; `biscuitSizeLabel` / `biscuitSizeWithArticle` the one size label, fu 848; the Auto too-narrow tail `buttPickSmall(fits)`, naming only the sizes that fit (fu 861); the Rows field `BISCUIT_FIELD_ROWS`, the two-row sentences `biscuitNoRoomRows`, `buttTooThinRows`; copy review fu 831 closed; takes the → units edge for a slot's place on its miter face, `biscuitPlace`, a face slot's centres, and the too narrow / too thin skips' lengths, fu 847 C): biscuitSlotNoun, BISCUIT_FAULT_PHRASE /
│   │                     biscuitSlotFaultSentence (the edit refusal), biscuitSlotKeyText (the Plans key), biscuitJointKeyText (a JOINED joint's key: `Biscuited miter, 3 #20 biscuits` / `Biscuit joint, …`, doubled `2 rows of 3 #20 biscuits each`, count the TOTAL; slot joint callouts), biscuitSlotNote (the diagram's note and, via biscuitSlotRow, Properties' row: `#20 biscuit slot, its centre <along>[ and <across>], in the miter …`) / biscuitSlotCutLine (the cut list's line: a SLID group's `, centres <across>,`, nothing for a centred one), each from miterSlots.ts' biscuitPlace (fu 831),
│   │                     slotKindWord (`splined` / `biscuited` / mixed, the joinery, Refine and Stretch words), BISCUIT_JOINTS_HOLDER / BISCUIT_TYPE_NOTE / biscuitTypeName (hardware),
│   │                     the planner's refusals (biscuitLeaning … biscuitLinkSplit, biscuitCutInTheWay) and the both-ways pair (biscuitAlready, and the splineAlready… / keyAlready… /
│   │                     dowelAlready… aliases Spline, Key and Dowel the miters use), biscuitedNote, the panel's labels, biscuitSlotRow (Properties' read-only row, naming its end,
│   │                     BI-R15). Never imports splineText.ts (a cycle: splineText reads these)
│   │                     BUTT BISCUITS (inv 70; copy review fu 847): biscuitSlotFaultSentence overloads ((name, MiterSlotFault) and
│   │                     (name, BiscuitSlotFault, s) for the face words), biscuitSlotFaultNote(f, face) / FACE_FAULT_PHRASE (`runs off its end|edge|face`, by
│   │                     the slot's face noun, fu 847 F), faceSlotCheckNote (the
│   │                     checks' message, `k of n`, fu 779), faceWord (`the length min end` / `width … edge` / `thickness … face`), faceBiscuitNote(s, place,
│   │                     faults, units) (the diagram note AND Properties' row, BB-R20: `#20 biscuit slot in the length min end, its centre 3" from the width min
│   │                     side`), faceBiscuitCutLine (the cut-list line, every centre), the panel's BUTT_HEADING / BUTT_BUTTON / FACE_SLOTS_HEADING /
│   │                     buttJointsCount(kinds) (`8 joints`, or `8 joints: 6 butt, 2 edge` when mixed, fu 847 A), the planner's BUTT_NO_JOINT, BUTT_COUNT,
│   │                     buttLeaning, buttSkipped and its reasons (buttTooNarrow(size, run, need, units), buttPartTooThin(name, size, need, units),
│   │                     buttTooThin(size, need, units): the planner's numbers, the run floored and the need ceiled again to the display tick, fu 847 C;
│   │                     buttAlreadyBiscuited, buttAlreadyJoined, buttShaped, buttTooShortFor, buttInTheWay, buttFaultReason (`its slot in …`, fu 847 D)),
│   │                     buttOutsideDefinition, buttLinkedDisagree, buttLinkSplit, buttBiscuitedNote (identical reasons given twice or more grouped into one
│   │                     sentence, in first-skip order, fu 847 B); FACE_BISCUITS_KIND (`biscuited joints`) (FACE_SLOT_REFUSAL deleted, fu
│   │                     970), slotKindWord (the Refine note and Stretch), biscuitSlotsAcross (Stretch), faceSlotsOnJointEnd / faceSlotEndRefusal(joint) (THE endRefusal hook
│   │                     for dovetails and box joints, here because it returns words; it reads biscuitSlots' faceSlotsAtEnd), faceSlotCutByJoint
│   ├── checkedText.ts    the two bench-line builders every slot/hole/tenon line shares, importing nothing (biscuits Task 9): endWord, `checked` (the ` — check: <first> (and N more)`
│   │                     suffix); holeText.endWord and rectTenonText.checked re-export them
│   ├── splineFixtures.ts TEST-ONLY (never import it from a module): stile / rail / frameParts (a 4-part 45° frame), boxParts (a case-mitered box),
│   │                     rabbetedFrameParts (the frame rabbeted at the inside, or outside, back edge: SM-R14), scarf (a collinear splice), sleeveParts
│   │                     (a standing case sleeve)
│   ├── checkTolerances.ts TOUCH and REST_AREA, in a LEAF module (imports nothing): legSockets.ts, tenonJoints.ts and dowelJoints.ts read them, and
│   │                     designCheck.ts (which re-exports both, so every old import site stays valid) imports tenonJoints, so taking them
│   │                     from designCheck would cycle (designCheck → tenonJoints → legSockets → designCheck; ruling T7d)
│   ├── caps.ts           THE size limits (code review R7, D3; `docs/versioning.md`): `capFault` on the RAW document (each definition once, stopping at the
│                     first limit), asked by `migrateDocument` before `repairTree`, by the store's `edit()` and by `createProject`; the sentences.
│                     Since fu 878 also a part's cuts, its cut grid's cells and cells × cuts (`cutGrid` over `cutRegion`, the ONE grid home) and
│                     its curve chords (`curveChords`, an arc as 24; Generate's `convertPart` asks it before any body), on a part and in all
│                     (each stored part, Shape and definition once).
│   ├── camBolt.ts        THE cam-and-bolt recogniser (cam-and-bolt chunk 1, inv 50; no schema change; a leaf over holes.ts, which must never
│   │                     import it). The recogniser:
│   │                     camPartners (spec §3.1's seven clauses on Hole instances, conservative; one to one), camRole,
│   │                     camPairRows (WHOLE pairs of rows), camRowIds (rows with any paired hole; memo keyed on the holes array AND the
│   │                     board's three dimensions), withMates (partGeometry's: a paired hole copied with `mate`, every other hole the same object), separatesPair (R11: a paired
│   │                     hole still there but unpaired — the Holes panel refuses such an edit), camFloorPast (fu 599: the near miss that stays a fault, never a pair — the
│   │                     bolt reaches PAST the cam's floor centre line and nothing else fails; the cam and the depth it must exceed, confirmed by `meets` a hair deeper; the refusal's WORDS only). `meets` clause 4 has three floor cases by `camFloorCase` (clear, touching, dipping; past-centre is the refusal), clause 6 reads the INSCRIBED radius for a dipping pair
│   ├── camJoint.ts       (camJointEnds: `camJoints` with each joint whole, its axis and side, read by explode.ts, fu 1142) THE two-part cam-and-bolt planner (cam-and-bolt chunk 2, inv 50; no schema change; imports camBolt, holes,
│   │                     holeFaults, legSockets, treeEdit): findCamJoint (A's end butting B's face, both selection orders; refusals
│   │                     2–6 of spec §3.4; R4/R5: only what changes the END refuses; R8: many candidates refuse as none),
│   │                     camJointPlan (the layout with holes.ts' defaultCamLock(b, end, count?, camFrom?), reuse of A's pair and of a
│   │                     B bore, B's bores by legSockets' boreRow, judged camPairs: false; checks 7–8 in R10's order, R17's narrow refusal before
│   │                     defaultCamLock, R18's bare-face refusal on the trial write (a co-user's B bore against no part); holesKey is the
│   │                     storage-target rule for linked users, R9) → { writes, reused, notes } | string, defaultCamJointCount,
│   │                     camFaceOptions (exactly two {from,label}, R2) and defaultCamFrom (the panel's), CAM_JOINT_MAX (12); the
│   │                     three caller-bug throws stay (R14: the panel and the store catch them);
│   │                     FIT AGAIN (fu 602): when A's pair is reused and B bores are missing, the nearest shifted set of B's loose bores is moved in
│   │                     place (plan.moved: ids; two equally near sets refuse CAM_JOINT_TWO_FITS); R18 and the notes cover moved rows;
│   │                     camJointStaleFits(doc, id) the readout's reader (world order, kept when a plan moves rows or ties);
│   │                     JOINED (fu 605): joinedAt (private) is the ONE "already joined" decision (A's whole pair at the end AND every
│   │                     planned B bore stored, existingBore), read by the ALREADY refusal and by camJoints(doc) → { a, b }[] world ids,
│   │                     THE recogniser the support check reads (inv 39 (d)): one end-into-face candidate, neither part leaning, joinedAt;
│   │                     the planner's write refusals (containers, mirror, one holes storage, a featured end) are not part of it; gated on
│   │                     camRowIds; a bore-core throw reads as not joined (logged); camJointStaleFrom(doc, bId) B's side of the stale reader
│   │                     (fu 609: over cam-pair holders whose end butts B, candidatesFrom first, then camJointPlanFit; kept when fitted)
│   ├── camJointText.ts   THE cam-and-bolt joint's copy: every refusal sentence, the link note, the panel's words (no → units edge:
│   │                     no length is printed); names come in as given (displayNames); fit-again words: camJointStale / camJointStaleNote (the stale line), camJointStaleFromNote (B's readout, fu 609), FIT_CAM_JOINT (the button), camJointMovedNote, CAM_JOINT_TWO_FITS; camEndWord (fu 606: an end by the world direction it faces, the Align words lower-cased; the joint line and camJoint.ts' camLockEndWord for the Add hole Cam lock presets); the cam hardware words (fu 600, drafts for fu 1014): CAM_LOCKS_HOLDER, CAM_TYPE_NOTE, CAM_TYPE_NAME
│   ├── holes.ts          THE hole geometry (inv 50): POINTED BOTTOMS (fu 334, schema 62): `coneReach` (118° bit, or the row's `pointAngle` 135°/90°, fu 1082, schema 71: `validPointAngle`), `pointCandidate` (the row half of the decider: point, blind; tilted rows too since fu 1079), `Hole.point` on a candidate's instances, the point piece (`role: 'point'`, a `tip = 0` frustum) last in `holePieces`, found by `pieceRole` (on a TILTED hole it runs along the bit from the bottom disc's centre and starts square to the bit: `ringOf`, `tiltedBox`, `tiltedPrismOf`, `insideTilted` and the envelope's slices ask `pieceRole`; fu 1079, tests `holeTiltPoint.test.ts` and `holeTiltPoint.draw.test.ts`); the multi-piece gates are head OR point; the cam's FLOOR WINDOW (fu 599; `DIP_MIN` 1e-4", `CamFloorCase`/`camFloorCase` THE case decision by `δ = t + r − D`, `CamGroove`/`camGroove(h, n)` THE ONE home of every floor-window point (P, P₁/P₂, Q₁/Q₂, the open loop, computed once; `camGroove(mateHole(cam))` is bit for bit `camGroove(bolt)`; a point within `FLOOR_SNAP` of a far-ring vertex IS that vertex), `camGrooveRims` (the rim segments of the groove), `camFloorRun` (the cam's floor contour P … P around the notch)); HOLE_FIELDS (inv 40; holeRowValues appends each PRESENT tilt key's name BRAD POINTS (fu 1081, schema 63): `pointReach` the ONE reach (twist `coneReach`, brad D/4), `Hole.pointRadius` (D/8, brad only), the point piece from that radius (the floor an annulus). fu 1080: `holeEnvelope` slices a point into POINT_SLICES (4) cylinders.
│   │                     FAR-SIDE COUNTERBORE (fu 572, schema 65, inv 50): `HoleRow.exitHead`/`exitHeadDiameter`/`exitHeadDepth` (all three or none; depth from the EXIT
│   │                     face), `hasExitHead`, headProblem's `exit-blind` (judged BEFORE the entry reach test) / `exit-not-wider` / `exit-headless`, `Hole.exit` {radius, reach}
│   │                     (holeInstances sets it only on a headed through row), `defaultBoltAndNut` (the 'Bolt and nut' preset), `exitDefault` (what the tick of 'Counterbore the
│   │                     far side' stores; null with no room), holePieces' `[head, bore, exit]` (the exit LAST, role 'exit', read by `pieceRole`; `[0]` stays the entry head by design; the bore
│   │                     `through` kept, ends at the exit step, air when the heads meet), holeRims (fu 577 (1): a head's and an exit's far ring clamped to the hole's depth); headsMeet (fu 1091, inv 50: THE decider of a heads-meet row's drawn union, `near`/`far`/`at`/`step`/`crease`; `headsMeetRings` its rings, holes.ts' own), read by holeRims, holeDrawing's meetLines, grainTiling's union branch and cuttingPieces, holeVoid, snapPoints, diagram.ts and PartDiagram.tsx; tests headsMeet.test.ts (decider, rims, Plans lines, snaps); tests holeExit.test.ts (legality, loader), holeExit.geometry.test.ts (pieces, rims, mesh), holeExit.faults.test.ts, holeExit.draw.test.ts (drawings, void, diagram, snaps), store.exit.test.ts (the refusals), panels/Holes.exit.test.tsx (checkbox, fields, preset)
│   │                     HEAD (counterbores, schema 30, inv 50): HeadKind, HEAD_ANGLES, hasHead, headReach (THE countersink depth formula), headProblem (THE
│   │                     legality decider: malformed / not-wider / too-deep / tilted; loader and store), Hole.head and .tip, holePieces (the head and the bore, frozen
│   │                     and memoised by the Hole), holeEnvelope (pieces with tip dropped: the conservative form the faults read), radiusAt (exact at both ends),
│   │                     frustumPrismOf; the whole headed Hole's ring / prism / touches stay bore-only, readers use the pieces
│   │                     then value, Ruling P1), sameHoleRow, copyHoleRow, mirrorHoleRow (inv 44; the tilt rides the flags),
│   │                     Hole's `bit` and `reach` (axial), tiltedHole (THE gate of every tilted branch), holeRegion (a bore's box,
│   │                     exact for a tilted one), holeBottom,
│   │                     mm (n / 25.4, as parseLength), defaultHole/defaultShelfPinRow/defaultHingeCup (35 mm × 1/2", 3" from
│   │                     the min end of the LONGER in-face dimension, 22.5 mm in; fu 343), holeInstances/boardHoles, holeRing/
│   │                     holePrism (memoised by frozen Hole identity), clipPolygon/clipPlan/minusPrism/minusCover, holeRims, insideHole
│   │                     Cam pairs (inv 50): Hole.mate (the partner's geometry, set only by withMates), camLoop (THE intersection loop,
│   │                     memoised per frozen hole), mateHole (the partner rebuilt from `mate`; never memoised), holeRims draws a bolt's
│   │                     mouth and loop, defaultCamLock (two rows, or null) / defaultCamBoltBore (5 mm × 12 mm)
│   │                     fu 449 (schema 70): a REAMED row: `taperPlain` / `validTaper` (the row-local legality, `TAPER_MAX` 20°), `Hole.taper` = tan(θ/2), `radiusAlong` (unclamped), `widest`, `farRadius`, `closingRadius`, `coneGenerators` (shared with the tenon) / `coneSilhouettes`, `coneGenerator` (fu 1099 (e): the generator's direction through a point, read by `slideToCut`)
│   ├── holeWorld.ts      THE world-words hole converter (inv 50; model-facing, no → units edge): holeSnap (nearer of 1/64 in and whole mm), worldHoles
│   │                     (stored rows → WorldHoleRow), holeRowsFor (world rows → stored, the grid on the STORED distances; shape faults = loader drop rules + the 1/32 plane rule + MAX_MAGNITUDE; canonical
│   │                     alongFrom 'min', 'max' when min cannot express a loader-legal row; across side nearer, else far), sameHoles (centres as a SET),
│   │                     sortHoleRows fu 1078: the form's `point` mirrors the stored field both ways (true or no key); `sameHoles` is blind to it, `restoreHoles`' `withPoint` (generated.ts) applies the model's, keeping a stored `pointAngle` only while the model's point is a twist point (fu 1082). fu 1081: the form's field is `bottom` (flat | twist | brad ↔ no key | true | 'brad'; `bottomOf`/`pointOf`).
│   ├── holeDesignFaults.ts holeDesignFaults: a strict fault in a model-authored row → 'hole-fault' violations (message names the row's first centre; `shown`
│   │                     copy through holeText, so this module takes the → units edge, not holeWorld) fu 1078: a too-deep whose fault names the point reads `has a point that runs through the part`.
│   ├── holeFaults.ts     POINTED BOTTOMS (fu 334): `pointHonoured` THE point decider (pointCandidate + not cam-paired + not entering; its body `pointRefusal` names which, fu 1083: Properties words each), `honourPoints` THE drop, `honouredHoles` what every reader outside holes.ts takes; holeFaults (THE strict rule: breaks-out, off-flat, meets-hole (with `camFloor` on a cam-and-bolt near miss, fu 599: words only; `holeVoid` gives a touching or dipping pair's cam and bolt the groove's pieces, open where they meet, R12), meets-mortise (inv 67, mortises.ts boreMeetsMortise), too-deep, too-shallow; a tilted bore exact or fu 1081: `honourPoints` drops `pointRadius` with `point`; `holeVoid` caps a brad point's floor annulus. fu 1080: meets-hole caches each envelope per call and skips pairs by `envelopeBox`.
│   │                     FAR-SIDE COUNTERBORE (fu 572): `tooDeep` = entry reach + exit reach >= the face dimension (touching counts); holeVoid's exit annulus (the bore opens
│   │                     into the exit piece: step ring to the bore's far ring, never a disc; heads that meet draw two closed heads, no bore)
│   │                     Headed rows (inv 50): faults judged per piece over holeEnvelope; a through row's head reaching the far face is too-deep;
│   │                     a countersink is CONSERVATIVE (its mouth cylinder) except against an edge
│   │                     CONSERVATIVE, never under — the unclipped mesh trusts it), tooShallow, stockChecks (each plane carries its cut), holeInStock (clean;
│   │                     false for an entering bore); cutEntry (THE recogniser of a bore entering through an end cut's face, aprons inv 50/66: square,
│   │                     headless, blind, `length` face, a single-hole row, the end's END MITER (endCuts) when it reaches the bore, else, when the end has no single
│   │                     end miter, exactly one reached cut (fu 828), every generator crossing inside the depth; off-flat then judges every OTHER angle cut over the
│   │                     bore's WOOD piece, squareEntryOffFlat), cutMouthT, slideToCut (a reamed bore's along its generator, fu 1099 (e)), cutHoleRims, holeVoid (fu 830: a hole's void as convex pieces of the rims' OWN
│   │                     rings and caps — an annulus at a counterbore's step, none where a countersink meets its bore or a cam bolt meets its
│   │                     cam; an open notch's one piece cut back to the stock at its edge and CLOSED on that plane, `notchVoid`, fu 1098 (e); X-ray's ghost
│   │                     reads it); offFlat's `skip` (the entered cut's run is air);
│   │                     intoCurve: a hole meeting a curve's waste is a breaks-out carrying `curve` (not `edge`); a round
│   │                     tenon's square-span view curves are skipped (its own meets-feature judges a hole in its zone)
│   │                     a recognised cam pair skips its partner in the meets-hole search and keeps searching (THE one exemption site,
│   │                     inv 50); `{ camPairs: false }` for the planners (stretchers, legSockets)
│   │                     PLUGS DRAWN (fu 1085, inv 50): `pluggedEnds` THE decider (a row's `plug`/`exitPlug` on a counterbore, only for a hole
│   │                     `holeInStock`), `openPieces` (the pieces less the plugged ones), `airHoles` (fu 1100 (e): the air the guide hits and
│   │                     `stockProbe` test, gated by `hasPlugs`); a plug's top is long grain: on an end-grain face, or in a part of another family
│   │                     (a solid plug wood in a sheet good), `plugFacesMesh` takes `crossGrainPlan` (`grainTiling.ts`, fu 1100 (b), (c))
│   ├── holeText.ts       holeLine (THE bench line; pitch at 1/64 at least, whole mm shown; a faulted row's `— check:`), camFloorRefusal (fu 599: the Holes
│   │                     refusal for a cam-and-bolt near miss, the shallowest cam depth on the hole grid STRICTLY past `camFloorPast`'s depth (the bolt's centre line on the floor), null when it would not stay blind),
│   │                     FAR-SIDE COUNTERBORE (fu 572): `, far side <D> counterbore × <L> deep` on the bench line (`farText`), the too-deep note 'the counterbores meet inside the
│   │                     <face>' (hasExitHead), `headsRunText` (ONE home of the panel's heads-run-through refusal, inv 19)
│   │                     faceOptionText (THE Face select's option words, Holes and Mortises), the Hinge cup link's words (HINGE_LINK_*, hingeLinkTo, fu 665),
│   │                     holeHeadText (THE head words in the bench line; metric 0.1 mm), holeSizeText carries it; every DEPTH (row, end-cut, head, a dowel square to a miter face) prints through the private `depthText` = holeLengthText's diameter format (metric 0.1 mm, imperial byte for byte; fu 1021); headless lines byte for byte;
│   │                     holeSizeText's `inWood` (`… deep from the end cut`) and entryInWood (an entering single-hole row's depth from the cut face)
│   │                     miterFaceWhere (an entering TILTED bore's position ON THE MITER FACE: from the long point, and from a side; DM-R9; a bit square to the face reads `bored square to the miter face`, fu 824 D)
│   │                     holeFaultText (THE fault words), distinctFaults (too-deep and too-shallow once), endWord/edgeName (→ units);
│   │                     a tilted row's words (the angle off square and sightline, or the end/side a one-plane tilt leans toward;
│   │                     a blind one's `, depth measured along the bit`); socketFaultWords (a fault as what a socket would do);
│   │                     faultKey (a breaks-out keyed `:edge` or `:curve:<id>`, distinctFaults on the same key);
│   │                     curveWord (THE one home of hole-into-curve words: "the roundover", "the cove", … or the curve kind)
│   │                     camPairLine (a WHOLE cam pair's ONE line, cut list and Holes panel; metric depths at 0.1 mm), CAM_PAIR_ALONG,
│   │                     CAM_PAIR_PARTIAL (the pair-edit refusals)
│   │                     boltTypeName / nutTypeName / washerTypeName (fu 1090: the bolt, nut and washer type names `5/16" × 1" hex bolts`, `5/16" nuts`, `5/16" washers`; boltHardware.ts reads them); fu 1093: `boltTypeName(length, units, size)` names in the SIZE's own system (`boltNameUnits`), and `boltFitText` / `boltUseLabel` are the Holes note's two sentences and its button, in the size's own system too (fu 1095)
│   │                     fu 449: `taperAngleText` (`6°`, `12.8°`) and `taperWords` (`, reamed 6° taper (… at the far face / at the bottom)`), on the bench line and the Plans key
│   │                     fu 1116 (f): `tiltAngleText` (`13.0°`), the ONE 0.1° formatter of a bore's angle off square: `tiltText`'s tilted row line, `holeTiltReadout` and `tenonText`'s oblique pin words (`tenonPinWords`)
│   ├── tenonText.ts      THE round tenon words (→ units: it produces strings): fu 460: `roundTenonedLeftAlone` (joinery's left-alone sentence for a round-tenoned part, read by recipes.ts `leftAloneReason`); tenonFaultText (the fault copy, verbatim), tenonLine (THE Fu 1099 (b) (approved words): `tenonWedgeWords` (bench line and Plans key), `WEDGE_SPREAD_LABEL`/`WEDGE_SPREAD_OPTION`, `roundWedgeAcrossGrainNote`, and the `wedges` fault's words (`wedge-fat` reuses the rect tenon's verbatim). Fu 1123: Bore leg sockets' leg-copies refusals with "Tenon the legs" ticked, `legCopiesOffSeat` (a copy under no seat) and `legCopiesDisagree` (copies under seats whose tenons differ), returned by `legSockets.ts` `fitLegs`; never the seat-copies `socketsDisagree`; names joined by `cornerText.ts` `joinNames`.
│   │                     bench line; the diameter at hole precision, holeLengthText; a faulted one's `— check:`), shoulderFromFarEnd
│   │                     (THE shoulder number, bench line and Properties readout), TENON_END_TAKEN / TENON_END_FIXED /
│   │                     TENON_SIZE_POSITIVE (the store's non-fault refusals, ruling T8b), tenonStale, legTenonFaulted
│   │                     fu 449: `tenonTaperWords` (`, 6° taper (… at the tip)`, bench line and Plans key) and `tenonDiameterText` (a TAPERED tenon's diameters at 1/64" at least: its shoulder is fitted to 1/64"; read by the panel's field too), the fault words for `taper-closes`
│   ├── rectTenonText.ts  THE rectangular tenon and mortise words (→ units): rectTenonLine / mortiseLine (the bench lines; a faulted one's
│   │                     `— check:`; the mortise judged with the band types), rectTenonText / mortiseText (the Plans key lines), mortiseTenonKeyText (fu 714: a seated pair's ONE joint line, `Mortise and tenon <T> × <W>: tenon … ; mortise …[; tenon flush with the far face]` — the through relation its own LAST clause, copy review fu 1056, composed from the same clauses as rectTenonText / throughRelationText / mortiseText, no position words; draft words, copy review fu 1056), throughRelationText (the relation words: Properties tenon line and Plans key only), the fault copy (the `'haunch'` sentence), the haunch / step words in `rectTenonLine` (top / bottom edge from the world frame), `mortiseText`, `mortiseFitText` (ONE `stepWords`: the slot clause, top / bottom end from `stepDirection`; `mortiseFaultText`'s step-alone `size` sentence; `mortiseFitHaunchAcross`), `MORTISE_FIT_STEP_CHANGED`, the Haunch select's `HAUNCH_NONE` / `haunchOption`; `verticalWordsOf` (a cut-list row says top / bottom only when every member gives the same words, fu 756);
│   │                     the mortise's tilt words are holeText's `tiltText`. Cut list: `rectTenonSignature` / `mortiseSignature` (inv 40). A Domino mortise whose section matches its size is named by it (`Mortise for a Domino 5 × 30 in …`; fu 915 C), a disagreeing mark prints the numbers.
│   │                     The Tenons/Mortises sections' labels, `rectTenonShoulders`, the grow and kept-fault notes, Mortise to fit's readout.
│   │                     `rectJointedLeftAlone(part, b)` (fu 905 D2: joinery's left-alone sentence for a tenoned or mortised part, recipes' `leftAloneReason`), `rectJointedNoun(b)`
│   │                     and `rectJointKindsNoun(tenons, mortises)` (the joined Refine's unjoined note, run.ts `joinChangedText`): all three over the private
│   │                     `rectJointWords`, THE one home of `a mortise` / `mortises` / `a tenon` / `tenons` / `tenons and mortises` (copy review fu 972).
│   ├── holeDrawing.ts    a cam pair's groove (fu 599): `boltLines`, `farRimLines` (the cam's own floor rim) and `grooveRimLines` draw each projected line ONCE (clear pairs byte for byte, `drawingIdentity`); miterSlotDrawingSegments (inv 68: per slot its mouth outline, wall edges and floor, tagged by slot id; a clean slot visibleOnly its mouth,
│   │                     FAR-SIDE COUNTERBORE (fu 572): the exit is a second MOUTH piece (its far-face rim never `into`-tagged), the bore's far ring (the exit step's inner ring)
│   │                     is R9 mirrored (`farInner`), and a head or exit outrunning the part is clamped to the far face (fu 577 (1))
│   │                     PIN CROSSINGS (fu 1122 D6, inv 50): a crossed pin's walls cut by `cavitySpan` (`cutOut`), its loops drawn by `loopLines` (`crossingLoops` at 96; a mortise loop edge-on one segment; none for a clean pin under visibleOnly), a crossed socket's walls cut by `boreSpan`; mortise lines uncut (unreachable); tests pinCrossingDrawing.test.ts
│   │                     headedLines/squareLines tag a head's inner ring (each piece's mouth past the head) with `into`, and keep it under visibleOnly when seen into the head (R9)
│   │                     BISCUIT slots (biscuits spec §5): after the mouth, the two DRAWN arcs (`miterSlotLines`' walls) through `arcOutline` (a chain whose plane is edge-on to the view is ONE
│   │                     segment; a faulted biscuit draws its edge-on segments as other faulted lines do); drawing.ts tags the segments `biscuit`
│   │                     a faulted one clipped to the stock; drawView's only source of slot lines: holeDrawingSegments stays the holes' alone); miterKeyDrawingSegments (inv 69: per kerf its miterKeyLineSet, tagged by kerf id; visibleOnly the edges on the outside face; drawView keys them `featureTag(id, 'key', …)`); mortiseDrawingSegments (inv 50, 67: mouth, walls, bottom through mortiseLines; an edge-on clean outline ONE segment; when the mouth is
│   │                     seen edge-on every mortise's lines are drawn ONCE on the sheet (`onceOnSheet`: collinear overlapping runs merged, the NEARER
│   │                     whole kept, fu 723; other views byte for byte as before);
│   │                     visibleOnly a clean mortise's mouth only; the band types passed; a stepped mortise's step lines, a run-out step drawn to its trim via `mortiseDrawState`) and
│   │                     holeDrawingSegments: one part's hole lines for the Plans sheet (inv 50), world space — every rim as a
│   │                     an entering bore's mouth rim on the cut plane (cutMouthLines: the slid ellipse, one segment edge-on; aprons inv 50)
│   │                     Headed rows: the head rim (R) and the step or cone-to-bore rim (r), stepped or tapered side silhouettes via holePieces; visibleOnly keeps a clean headed hole's mouth rim only (fu 570)
│   │                     DRAWING_HOLE_SEGMENTS (96)-gon, a rim edge-on to the view as ONE segment (chunk 2 R2), then the wall's two
│   │                     silhouettes (none looking down the axis); built only through `toWorld` (inv 44); decides nothing hidden;
│   │                     a tilted bore (tiltedLines): mouth and exit rims on the face planes, a blind bottom square to the bit, silhouettes along the bit
│   │                     a cam pair (inv 50): boltLines (silhouettes end on the cam, no bottom rim, the loop drawn in every view) and
│   │                     camLines (the generator facing the bolt split over the window); `squareLines` untouched for unpaired holes
│   │                     biscuitSlotDrawingSegments(b, toward, visibleOnly, bandTypes) (inv 70, gated on hasBiscuitSlots): a clean face slot's mouth and its two
│   │                     DRAWN arcs through arcOutline, no floor; visibleOnly the mouth only; a faulted one faceSlotLines clipped; drawing.ts tags it `biscuit`
│   ├── curves.ts         THE curve model (inv 53; fu 1150 (c): `cutoutCurve`/`cutoutFields`/`cutoutFits` the rounded-rectangle opening, `defaultCutout`/`defaultPocket` its presets (cutouts.test.ts); fu 1154 (a): square corners at radius 0, four lines (squareCorners.test.ts, panels/squareCornerRow.test.tsx); fu 365: `recessView` turns a stored `recess` into its square-span view curve (fu 1158 (a): carrying a round floor's radius as `CurveSpan.floor`; `floorBound` its plan bound, `floor-too-big` its fault; pocketFloors.test.ts, panels/pocketFloorRow.test.tsx), `jointSpan` tells a joint's waste from it, `defaultRecess` the preset (recesses.test.ts); fu 1146 (b): `handholdCurve` writes a handhold (an inner slot with round ends, arcs bowing outward), `handholdFields` reads it, `defaultHandhold` the preset (handholds.test.ts); fu 366: `tracedCurve` writes an Arch's, notch's or Free curve's twin on the next face, `tracedTwin` finds it exactly (compoundCurves.test.ts); fu 364: a `spline` segment built AS its chords (`LocalSpline`, `splinePoints`, `SPLINE_CHORDS_MAX`), the Free curve (`freeCurve` / `freeFields` / `defaultFree`), the `crosses-itself` fault, decided by `outlineDropped`, THE loader drop predicate (`document.ts` `validateCurveCuts` drops on it); fu 417: `bowFields` / `cornerFields` read a shifted Bow or corner at any start offset, from either end, `BowFields.start` / `CornerFields.start` only when non-zero; `bowCurve` / `cornerCurve` take an optional `start`; a leaf, never imports shoulders.ts or curvePlace.ts): CURVE_FIELDS (inv 40), CURVE_TOLERANCE 0.005 / SEGMENTS_MAX
│   │                     (round tenons: CurveSpan.square and squareSpan — a span whose stops are plain walls with no run-out, a tenon's waste)
│   │                     24 / STORED_MAX 64, copyCurve, mirrorCurveCut (inv 44), localSegments/arcOf (LocalArc: centre, radius,
│   │                     rise, crown), curveOutline (chords ON the arc), smoothLines, bowsInto, wasteContains/isAir (P3),
│   │                     circleMeetsWaste/rectMeetsWaste, rectOverlapsWaste (joinery's open test, P4: a side counts only where
│   │                     wasteOnSegment finds a stretch of it inside) / wasteOnSegment (P6's end-line length), curveFaults (THE decider: runs-off, cuts-through), convexPieces (ear
│   │                     clip), curvePlan (CLIP or SPLIT; the strengthened P6), splitPieces; writers/readers archCurve (a notch's rise is half its STORED chord, fu 416)/archFields,
│   │                     bowCurve/bowFields (bowFields(c, part): a MAX-end Bow, a mirror's, only at the part's whole edge, `from: 'max'`, which bowCurve writes back; fu 877 F3), cornerCurve/cornerFields, deriveCurveKind/curveKindChoice/curvePlacement (each takes the part), curveKindWord, presets defaultArch/
│   │                     Notch/Bow/Corner/Corners; CurveSpan / ViewCurve / spanOf (a stopped profile's VIEW-ONLY `span: {lo, hi, stopLo, stopHi}`,
│   │                     never stored; `curveValues` appends it only when present, P18); halfCircleSlack (THE loader's half-circle slack, shared with
│   │                     curveWorld); wasteBounds (a curve's waste bounding box in stored (u, v) over the TRUE arcs, clipped to the face: the
│   │                     checks' contact step, inv 38); runtime imports `geometry` only
│   ├── curveDrawing.ts   curves on paper (inv 47, 53): DRAWING_CURVE_TOLERANCE 0.001 / DRAWING_CURVE_SEGMENTS_MAX 96,
│   │                     curveDrawEdges (each model chord + a fine path of nodes ON the true arc; ends stay on the chord, Q4;
│   │                     deep-frozen, memoised), curveSilhouettes / silhouetteLines (Q1; the probe offset); EDGE_ON 1e-9 / facing (THE one
│   │                     facing test, fu 386), outlineFaces, curveEdgeLifts (every model edge's along-view probe lift); imports geometry, bodies, snapPoints, curves
│   ├── profiles.ts       edge profiles (inv 53; the `chamfer` kind: stoppable, All round, following, two legs (`size` along the broad face, `depth` down the edge only when unequal, fu 892, schema 56; never oriented by `facing`); `chamfer-full`, an authoring-only fault, never a build change): ProfileKind/PROFILE_KINDS, PROFILE_KIND_WORD (THE kind words, Roman ogee capitalised; PROFILE_KIND_LABEL
│   │                     derived for the panel), stoppedSeed (THE Run → Stopped seed, `min(3, L/4)` in from each end: Run → Stopped, the Chamfer
│   │                     preset, Stop it), stoppedChamferOf (fu 894: an Angles chamfer row as a stopped chamfer profile, null on a vertical
│   │                     arris, an overlong leg or a swept side), ProfileEdge/PROFILE_EDGES (8: long edges and ends, never through
│   │                     the thickness), profileCurve (THE writer), profileFields (THE reader: rewrite + exact sameCurve; a thumbnail with
│   │                     depth = size reads as a Roundover), profileAsymmetric (symmetric kinds stored at facing 'v'), defaultProfile
│   │                     (scaled per axis), DEFAULT_PROFILE_EDGE; fu 893: keptRunout (a chamfer's `runout: 'ramp'` kept only on a run with a
│   │                     station end; the store's add/update and the Profiles row normalise through it), profileSpan's `ramp`, the
│   │                     `ramp-swept` fault; the stored form (schema 18): PROFILE_FIELDS, profileValues/sameProfile/
│   │                     copyProfile, endToEnd, profileToFields/profileFromFields (v is always thickness: face = vFrom, side = u at
│   │                     uFrom, facing v ↔ 'face'), profileAsCurve (THE profile → geometry step), profileOf (the migration's reader),
│   │                     mirrorProfile (flag flips; a station run swaps on every mirror), geometryBoard (THE geometry view: curves then
│   │                     profiles as chunk 1's CurveCuts, memoised per part, idempotent, the same object with no profiles; a stopped one carries `span`;
│   │                     round tenons: each built tenon's view curves appended last; profileView is the view WITHOUT them, read by
│   │                     shapedFeatures so a tenon is never a feature of itself);
│   │                     a2: runDim, travelSign, endPos (THE station → coordinate), oneSide, canonicalRun (P11), profileSpan,
│   │                     profileFaults / viewProfileFaults (THE profile fault decider: stop-off, overlap; b1: runs-off, too-tight,
│   │                     overlap on the path's cover; memoised per view, deep-frozen); b1: the view's `profiles` holds exactly the SWEPT
│   │                     profiles (Q1; straight ones stay view curves), sweptProfiles, shapedPart (THE routing predicate: curves or swept
│   │                     profiles), fallsBack / runsStraight (the straight fallback: a saved End to end too tight to follow stays a2's view
│   │                     curve, I1 — ONE decision, in geometryBoard), reachDepth; b2: stopFallsBack (Q10: a saved one-side station run's
│   │                     fallback, decided FIRST — phase 1, every other profile by its shape, every path by stored presence —, memoised per
│   │                     part), harmFaults (what its following ADDS to another profile, against b1's all-straight baseline; part of its swept
│   │                     judgement), fallbackCause (the cause from the judgement that DECIDED the fallback), skeletonFits (memoised on chain
│   │                     content); the decision order: stops first, then every other judgement (phase 2) reads a fallen-back stop as straight;
│   │                     stop-off before runs-off; a two-side run never falls back;
│   │                     fu 1156 (c), (d) (opening runs meet spec R1, R2): two `{ around }` runs round ONE opening on one face are an
│   │                     `overlap` (runs round different openings skip the chord path); `meets-opening` when the
│   │                     band at the built reach (`bandReach(keptSection)`) reaches another opening open on the face (`bandMeets`: every
│   │                     other inner loop through the thickness and every recess open on that face, closed containment both ways; touching meets;
│   │                     openingRunsMeet.test.ts); fu 1166 (a), (b): `meets-profile` when its band overlaps the band of a run round
│   │                     another opening (`openingFront`, `convexOverlap`) or of an outer edge profile (`nearCover`); touching
│   │                     allowed, the outer profile never faulted; openingBandsMeet.test.ts)
│   ├── profilePath.ts    THE place a run becomes a path (b1, spec §3.3): faceOutline (the rectangle with the through-thickness curves' chord
│   │                     chains spliced in, each chord carrying its curve id and true arc), sideStretch (a side's chords; ends 'sharp' or
│   │                     'arc'), profilePath (the path at the TANGENT POINT: every fault and decision reads it; ends through / station /
│   │                     B1a mitre; `cover`, THE overlap source) vs builtPath (the same plus B1's ε past a station — construction only),
│   │                     isSwept (Q2: a loop, an End to end whose stretch is not its side's one straight segment, or a run round an opening);
│   │                     memoised, frozen; fu 1150 (b): openingCurve (fu 1154 (a): never a square-cornered one, `squareOpening` names that cause; THE predicate for a run `{ around }`: the curve through the thickness,
│   │                     cut through or recessed from the run's face (fu 1156 (a)), a handhold or cut-out form, no curve fault) and openingWord ('handhold' / 'cut-out' / 'recess' / 'pocket'); round an opening the
│   │                     path is the opening's own chords (clockwise, wood on the left), `loop`, an empty `cover` and `opening` set (its
│   │                     readers — skeleton.ts planChain, sweptEdges.ts — take the chords from the path, never the outer outline);
│   │                     b2: stationPoint (B2: THE station → outline point on its side's stretch, on the MODEL chords; a vertex belongs to the
│   │                     run-side chord, Q11), the `'stop'` PathEnd (`at`, `tangent` and inward `normal` from the station's full model chord,
│   │                     Q12; `onArc` when that chord is an arc, fu 1134 (b): `ramp-swept`'s test), stopZone (Q13: the end-chord zone), throughConsistent (Q17), stopRun (one side or two; the re-entry and CROSSED
│   │                     rules → null), judgedPath (the skeleton's path: `snap`, Q13's zone — never a fault's), `Opts` (`build`, `snap`,
│   │                     `presence`, `keep`, `without`), neighbourTakes (Q18's widened B1a; never against a fallen-back stop); isSwept (Q9)
│   │                     also a two-side run, or a one-side station run whose fault path is not one curve-free chord
│   ├── skeleton.ts       planChain, pathSkeleton (the path's truncated straight skeleton: a swallowed chord collapses, its neighbours
│   │                     rejoin; null, too tight, when its front crosses itself, `waveCrosses`, R7b — edge events only, so a narrow neck
│   │                     is caught there; an open chain's end-ray segments are left out), station clips (b2: a `stop` clip — the plane across the stop's model chord, its ray N, `end` lo/hi); a leaf
│   │                     below profiles/sweep so the fault decider can ask for it without a cycle
│   ├── jointClear.ts     THE clear-of-the-joint predicate (joints on featured parts spec §3.1–§3.2): notClear (angle cuts by touchedRegion,
│   │                     curves and profile view curves by featureMeetsBox (open), EVERY stored swept profile by sweptWasteMeetsBox (closed;
│   │                     a faulted one judged, a pathless one meets), bands by bandRegions; > 1e-9 on every dim; each feature once, its FIRST
│   │                     zone; a view-curve or swept judgement that throws MEETS and is console.error'd, `orMeets`), effectiveZone (a zone less its show-face slab), slabOn (THE slab range), JointZone, CLEAR_WORDS (re-exported
│   │                     from cornerText.ts). Imports neither dovetails.ts nor boxJoints.ts nor cornerPlan.ts (cornerPlan.ts and dovetails.ts
│   │                     import its values, call-time only); no → units edge (no length text); jointClear.test.ts, jointClear.throws.test.ts
│   │                     (the two judges mocked to throw: its own file)
│   ├── jointOverlap.ts   the KEPT-overlap notes (joints on featured parts spec §4.2, Task 6; since fu 660 read through cornerPlan.ts' `zoneHits`
│   │                     over dovetailNotedZones / fingerNotedZones, plus mortises): dovetailOverlapNotes / boxOverlapNotes (each
│   │                     panel computes only its own half; jointOverlapNotes, both at once, has no production caller) — one line per feature per
│   │                     jointed end a later edit (a resize, a stretch) brought it into (since fu 506 also a hole row and a stock-removing cut,
│   │                     `OverlapKind` in cornerText.ts, judged per zone by the store's add-time tests: holeTouchesBox; meetsRegion over
│   │                     clippedRegion, cutRunsThrough by the entry's run or the set's depth exempt, a set's own cuts never noted; a mortise too, CLOSED
│   │                     with HOLE_EPS — mortiseZoneHit, the store's add-time decider for new or moved mortises, inv 67 —; a J strip
│   │                     exempting nothing; imports cuts.ts, holes.ts, cornerPlan.ts), judged ZONE BY ZONE through notClear over
│   │                     dovetailJointZones / fingerJointZones (a J strip's line deduped onto its entry's dim/end; a pathless swept
│   │                     profile listed at every end); words dovetailOverlapNote / boxOverlapNote. Also jointZones (every dovetail zone
│   │                     then every finger zone, tagged by kind: THE extension point), addedJointHit (THE store decider, spec §4.2, JF-SD4:
│   │                     zone by zone, keyed kind|id|zone, the ADDED hit's kind or null; store.ts' jointClearRefusal words it), jointDims and
│   │                     clearPlacement (JF-SD14: an Add preset on a corner-jointed part — the default, else its mirror along a jointed dim,
│   │                     whichever addedJointHit takes first, else the default; no zones, the default untouched; read by AngleCuts.tsx,
│   │                     Curves.tsx and Profiles.tsx; panels/jointedPresets.test.tsx). Its own leaf so jointClear.ts imports
│   │                     neither zone home; read by Dovetails.tsx (DovetailsPart, dovetailOverlapNotes) and BoxJoints.tsx (BoxJointOverlapNotes, boxOverlapNotes, in Properties'
│   │                     Cuts section); no → units edge (no length text); jointOverlap.test.ts
│   ├── featureRegions.ts joinery's shaped-feature tests (inv 41, chunk 2): shapedFeatures, featureMeetsBox, featureTouchesBox (fu 780: the CLOSED twin, read by miterSlotFaults.ts `slotMeets`, so miter slots, kerfs and face slots count touching as meeting), featureFloorMeetsBox (fu 1023: mortises' term, CLOSED on the mortise's face axis and OPEN in the face's plane, `boxMeets`' rule: the open featureMeetsBox on the box grown FLOOR_GROW (8·CURVE_EPS) along the face axis; read only by mortises.ts `mortiseFaults`), profileClearOfDisc (fu 467: a straight profile along the length whose waste misses a centred disc; round tenons only), featureTouchesEnd, runsOutThrough, crossSectionOverlaps; curves.ts `rectOverlapsWaste` (open) / `wasteOnSegment`, sweep.ts `sweptWasteMeetsBox` (conservative box form), profiles.ts `PROFILE_KEYS`; bandRegions (chunk 3, P9/P10: each band's strip, the TYPE's thickness in from its side × the full run × the thickness, as stored; thickness-0 tape null; a missing type skipped — also `sites.ts`' inset clearance); featureRegions.test.ts
│   ├── sweep.ts          THE place a swept profile becomes geometry (b1, Q3, inv 48): sweptPlan/sweptPieces (skeleton faces × the kept
│   │                     section's convex pieces, plus the rest of the outline; round an opening (fu 1150 (b)) the rest is `restPieces`: the outline's convex
│   │                     pieces minus the convex wave, null when the wave is not convex or not inside the outline; round a recess's or pocket's mouth (fu 1156 (a)) the opening's own region joins it, wood the curves loop then carves by `recessView`), keptSection (WALL_MARGIN 1/64": a wall at the reach held
│   │                     inside the band), builtSwept (the unfaulted swept profiles), sweptRunouts (a B1 station's a2 run-out),
│   │                     sweptAirTester / sweptWasteMeets (probe, hole faults), sweptWasteMeetsBox (joinery's conservative box form, P4), sweptNormals (smooth shading), sweptInnerLine (diagrams);
│   │                     the tag contract (`curve` on an outline chord's plane, `profileEdge` + `sweep` on a section face); memoised, frozen;
│   │                     b2: sweptStops (each stop's `StopFrame`, read off the BUILT path; memoised per view, frozen), bandReach; a B1 station
│   │                     clips only its own END of the band (`clipFaces`/`clipWave`: from that end to the first face wholly kept), a stop never
│   │                     clips; `SweptPlan.bands`/`restMore` only when an open path's two ends overlap (`endOverlaps`, `convexMinus`,
│   │                     `simpleLoops`, `trimWave`): the overlap takes BOTH chords' kept sections (any new plan reader takes `bands` when present);
│   │                     the `overlap` face tag on faces an overlap piece cuts; the probe past a stop is band air ∪ cutter air (a union);
│   │                     fu 1134 (b): past a RAMPED stop (`SweptWaste.ramp`, `stopAt`, `endStops`) the air is inRamp in the stop's frame and
│   │                     the band's rounded cap past that end is skipped; the footprint tests reach max(reach + BEARING, L)
│   ├── seams.ts          (chunk c2) seamIndex and `uncovered` (moved verbatim from grainTiling), `twinFaces` (exact opposite coplanar twin seams; one test shared with
│   │                     `withoutSeams`), `faceCover` (the mesh's and the fast edges' ONE cover of a face by the other bodies, memoised on frozen bodies)
│   ├── sectionEdges.ts   profileEdgeName / profileEdgeOf (moved from bodies.ts, re-exported there) and sectionEdgeNamer: one section-edge
│   │                     naming for a2's run-outs and b1's bands; a leaf
│   ├── sweptEdges.ts     sweptSmoothPair (inv 16): which two faces of one swept profile meet with no crease, both ways
│   ├── runout.ts         THE run-out geometry (profile runs a2; inv 48, 53): BEARING 1/4", profileSection, sectionFrame, runoutAxis,
│   │                     runoutPieces (the profile revolved about the bit's axis in INSCRIBED sectors — ρ_eff = m·(x−axis)/cos h,
│   │                     exact on every sector ray, so no step at the station), profileWasteContains/profileWasteTester (the closed
│   │                     oracle), profileAirTester (stockProbe's open form, P3), runoutNormal(s) (smooth shading), runoutReach (P14);
│   │                     b2: StopFrame ({at, F, N, end}: the station's MODEL chord, Q12), stopAxis (`at − BEARING·N`), stopRunoutPieces (a2's
│   │                     inscribed sectors in that frame; a2's functions untouched), stopRunoutNormals (the revolved normal about stopAxis);
│   │                     fu 893 ramp stops: a span's `ramp` (L) branches runoutPieces (rampPieces: the section scaled to the arris, one
│   │                     tetrahedron per stop, untagged planes), the waste and air testers (inRamp) and runoutReach (= L); fu 1134 (a)
│   │                     lamb's tongue: stopScale (THE hand-stop scale: 1 − u, or (1 + cos πu)/2), tongueSlabs (the slab count), a
│   │                     `tongue` span builds rampPieces as convex slabs whose chamfer planes carry their section-edge index, and
│   │                     runoutNormals' lineNormals branches to the true surface's normal; fu 1134 (b) swept ramps: StopRamp, stopRampPieces
│   │                     (rampPieces' planes in a StopFrame: x along F, s along N; tongue slabs alike), stopRunoutNormals' optional ramp
│   │                     (lineNormals for a tongue's true surface), inRamp exported (the scale test the swept air tester shares)
│   ├── curveText.ts      curveLine/curveLines (THE bench lines; a recess's round floor by `floorWords` and the bit by `floorBit`: core-box when 2r reaches the narrow side, else bowl-and-tray, fu 1158 (a); four equal corners collapse; a traced unfaulted pair collapses to one line, the part's first with the shop order (fu 366); a handhold's line gives its size, its centre by tape and square, then the shop order (fu 1146 (b)); four equal unfaulted profiles on one face
│   │                     collapse — a stopped profile never; profileName, filletWords), curveFaultText, profileFaultText / profileFaultNote
│   │                     (THE fault words) (→ units); b1: sweptLine (`<name> all round <face>`, `, round the corner(s)`, `, top on the
│   │                     edge`), RUNS_STRAIGHT_NOTE (the fallback's row note; the bench line has none); b2: runsStraightNote(kind) (the note
│   │                     by cause: too tight, would overlap another profile, would run off the part), stopWords (`, from <a> to <b>
│   │                     (stopped)` one side; `, from <Start> round <between> to <Stop> (stopped)` two, `<between>` walking the sides in travel
│   │                     order — never the path), sweptRun (a stop's `round the corner(s)` only for a through end at a corner arc); stoppedWord /
│   │                     stoppedKey (the stop words: `(stopped)`, `(stopped, ramped)`, `(stopped, lamb's tongue)`, and the Plans key's; two-side lines too,
│   │                     fu 1134 (b)); stopKeyWords (the key's stop words, also featureKeys' swept key)
│   ├── bandModel.ts      edge banding's stored model (inv 54; imports only `ids` and `types`): BUILT_IN_BAND (`band-iron-on`),
│   │                     BAND_KINDS, CORNER_RULES, BAND_SIDES (canonical: width-min, width-max, length-min, length-max), BAND_FIELDS
│   │                     (inv 40), canonicalBands, mirrorBands (inv 44: a flag flip), copyBand/sameBands/bandValues, withBands,
│   │                     withBandTypes, newBandType (`Tape 2`, `Solid edging`), sameBandType; the remembered built-in tape:
│   │                     withRememberedBuiltIn (New project, every field; fu 1039), withRememberedTapePrice (a generated design,
│   │                     price and length allowance only, after judging; fu 1044)
│   ├── banding.ts        THE band arithmetic (inv 54; re-exports bandModel; no `units`): coreSize, strips (per corner by
│   │                     `endModesOf`: Mitred only where a mitre can be cut, fu 419; a mitre at `atan(n / t)`), tapeRuns (true arcs; a corner arc shared by two taped sides half each), bandFaults
│   │                     (needs-straight, no-side, too-thick, tape-narrow) / bandFaultText, bandsMeetAtCorner (THE corner-words and
│   │                     Corners-select rule), cutStock (core copies, `bands: []`), stripBoard, stripId, bandSignature; memoised per
│   │                     (part, band types), deep-frozen; glueLines (chunk 2: THE glue-line geometry, board-local, per corner rule; the DECISION: drawn through glueSeams.ts' bandGlueLines, fu 1098 (b));
│   │                     visibleRun(part, side, t) (joinery-features chunk 3, P12: THE visible run from the stored rectangular cuts — a
│   │                     cut through the thickness and through the band at a run end shortens it; memoised per part, side and t, frozen),
│   │                     read by strips, tapeRuns (line chords clipped, arcs whole) and glueLines (F1: nothing after give-way, nothing);
│   │                     tests bandingVisible.test.ts (+ generate/joints/bandingVisible.joined.test.ts, the metric applyJoints case)
│   ├── bandText.ts       bandLine (THE band line, moved from cutlist.ts), coreNote (`Drawn at the finished size; cut … before banding.`) (→ units), edgingMeetsText (fu 781: a band type thickness edit that adds a joint feature's fault, Materials & prices)
│   ├── proud.ts          THE proud allowance (inv 72, fu 487/499, schema 77; no `units`): proudEnds (finger-set and THROUGH-dovetail ends, none
│   │                     under an end band), cutSize (the banding core plus the allowance per proud end; the core at 0), proudCutStock
│   │                     (cutStock with the same; the same array at 0). Read by cutlist.ts (row size and key, setup lines), purchase.ts,
│   │                     labels.ts, GlueUp.tsx. The model is never changed.
│   ├── proudText.ts      proudLine (THE proud line: cut over at which ends, what stands proud, stations from the finished end, the
│   │                     diagrams finished) (→ units)
│   ├── bandWorld.ts      THE world-words band converter (inv 54; AI-bands; model-facing, no → units edge): mintBandTypes (ONE design-wide pass:
│   │                     `veneer` → the built-in, a type id → itself, `solid <m>` → the project's first 1/4in solid type of m, else ONE minted
│   │                     `<Label> edging`; idOf throws on a key never given), bandsFor (world bands → stored, canonical; shape faults: a broad face,
│   │                     two edgings on one edge, a non-direction), worldBands (stored → WorldBand, the built-in as `veneer`); edgingKeyOf /
│   │                     bandTypeOfKey (fu 433): the ONE type id ↔ edging key encoding, a type id that would read as another key (`veneer`,
│   │                     `solid …`, `type …`) escaped as `type <id>`; read by edgingKeys, worldBands, mintBandTypes, roleLinks, designDiff and refineMessage
│   ├── bandDesignFaults.ts bandDesignFaults: a band fault on a model-authored band → 'band-fault' violations, one per (part, side, kind)
│   │                     (`message` the edge in world words, `shown` in bench words via holeText's edgeName); SKIPS a curved part (its
│   │                     bands are carried: carriedSummary reports them, never the model; final review I1) — since AI-curves, a name in
│   │                     `carried.bands` (an attempt's set is `carriedInResult`; Refine's `preexisting` uses `carriedFeatures(original)`; Generate's set is empty, B10), so a part the model just curved is judged
│   ├── profileWorld.ts   THE world-words profile converter (inv 53; AI-profiles, fu 430 chunk 2; model-facing, no → units edge): profilesFor
│   │                     (WorldProfile[] → stored, canonical: edge = one broad face + one side, allRound → loop; an end exactly 0 or the extent
│   │                     is THROUGH, within 1/32in only when not exact, else a station from the NEARER end on the hole grid (holeSnap) unless
│   │                     exact; `known` stored distances keep a turn exact; shape faults = the loader's drop rules + the edge rules, the text
│   │                     naming the broad faces), sortProfiles (PROFILE_FIELDS order), worldProfiles (stored → design form; null for a run on two
│   │                     sides), sameWorldProfile (THE exact-entry match: world forms, stations within 1e-9; `aBoard` reads an original on the
│   │                     ORIGINAL part, Ruling 10)
│   ├── curveWorld.ts     THE world-words curve converter (inv 53; AI-curves, fu 363; model-facing, no → units edge): curvesFor
│   │                     (`arch`/`bow`/`corner` WorldCurves → stored through archCurve/bowCurve/cornerCurve, sorted; an arch's stations through
│   │                     fromWorldOffset, from the NEARER end, on the hole grid unless exact; `known` = archStations (THE one helper, also turnCandidates': each arch's start, its arc's `to`, and dim −
│   │                     each, arches archFields recognises, arc = segments[0]); a rise within 1e-9 of half its written span → a notch; shape faults = the loader's drop rules on the STORED values
│   │                     (halfCircleSlack, a rise within it held) + the direction rules + a curve profileOf would move into profiles), worldCurves
│   │                     (stored → design form, canonical; null for a curve no preset reads or a bow shorter or longer than its edge), sortCurves,
│   │                     sameWorldCurve (THE exact-entry match: an arch within 1e-9, a bow's rise and a corner's radius exact; `aBoard` reads an
│   │                     original on the ORIGINAL part), curvesCarried (worldCurves null); imports only a TYPE from generated.ts
│   ├── profileDesignFaults.ts profileFaultKinds (THE design-path fault kinds: profileFaults + a straight run's curveFaults runs-off/cuts-through,
│   │                     R6.1; also read by carryText.faultKeys), profileDesignFaults ('profile-fault' violations, one per part, edge, kind and
│   │                     fault; a stopped run's span in `message` (decimal inches) and `shown` (display units); SKIPS a name in `carried.profiles` or a
│   │                     twoSideRun — an attempt's set is `carriedInResult`, `preexisting` uses `carriedFeatures(original)`, Generate's set is empty; AI-curves B10)
│   ├── curveDesignFaults.ts curveDesignFaults(flat, display, carried): a strict curve fault (curveFaults) on a model-authored curve →
│   │                     'curve-fault' violations, one per (part, curve, fault kind); `message` in WORLD words throughout (the edge, the run-past
│   │                     end via localToDir, the curve's world values in decimal inches), `shown` in bench words (edgeName, curveFaultText); SKIPS a
│   │                     name in `carried.curves` (AI-curves §4.1, inv 53)
│   ├── hardwareModel.ts  hardware's stored model (inv 55; imports only `./types`): HARDWARE_FIELDS (inv 40), HARDWARE_COUNT_MAX (999),
│   │                     PACK_SIZE_MAX, HardwareUse.per (fu 666: holes per group, a link's only, 2..999, absent = per hole, never 1; schema 55; `validateHardware` keeps a valid one, drops an entry with a malformed `per` or a typed one's), canonicalHardware (order: type, typed before linked, then `row`), copyHardwareUse/sameHardware/sameHardwareType, isCountedType (fu 1015: a biscuit, Domino, dowel or cam marker; the hole pickers skip it), withHardwareUse, withHardwareLink; HardwareType.bolt (fu 1093, schema 66: `{ size: '5/16' | 'M8', length }`, a bolt type's DECLARED length, not a counted marker; `BoltSize`, `BoltDeclaration`)
│   │                     fu 405: libraryPicks(project, library) (the library types an Add menu may offer: id and cleaned lower-case name not a project type's, library order; hardware library spec §3).
│   │                     fu 1094: libraryMatch(library, project, name) (the library entry a preset's NEW type becomes, whole, by name key; null when the project holds its id or name key, or it is marked; the caller validates the library).
│   │                     fu 1032: sameMarker (the ONE marker match), rememberedFor, sameRememberedNumbers, withRememberedHardware (store `edit()` only: a NEW marked type takes the remembered price, pack size and biscuit/cam weight, never a count; the store holds `rememberedHardware`/`setRememberedHardware`);
│   │                     (a link: `row` ABSENT on a typed entry), pruneHardwareLinks (`edit()` drops a link whose row is gone), mergeHardware
│   │                     (Ungroup; typed entries only); schema 36's `row` (inv 55); `hardware` is a SHARED field in LINK_FIELDS (inv 45)
│   ├── hardware.ts       THE hardware arithmetic (inv 55; no `units`): hardwarePlacements / hardwareKeys (fu 667: per type the DRAWN placements, a part per world part, an assembly per placed
│   │                     copy with every world part under its path; the project and derived lines none; keys `H1…` over `hardwareTotals`' order, only types
│   │                     with a placement: the ONE key derivation the Plans table and the exploded view's key balloons read; attribution, never a count), selectionHardware (fu 522: a selection's own holders' stored entries per
│   │                     type, each OCCURRENCE once via `isCovered`, a nested assembly per placement inside it; never the derived joint lines), unmarkedBiscuitNames
│   │                     (fu 835: biscuit sizes with joint pairs and no marked type, named as a planner names the type; gated on a stored slot, memoised); hardwareTotals (a part per placement, an assembly per placement of
│   │                     (fu 677: `dowelPairs` (gated, memoised) and the `Dowel joints` line per marked dowel type, one per pair of its diameter;
│   │                     `hasDowelRowOf` for the in-use count; `newDowelType`, the type Add apron and Dowel the miters add in their own edit)
│   │                     (fu 600, ruling R1, schema 54: the ONE marked `cam` type adds the derived line `Cam locks` (CAM_LOCKS_HOLDER), ONE set per
│   │                     drilled fitting, joined or not: Σ over `placedParts` (the project's parts once, a definition's per `placementsOf`; Shapes
│   │                     resolved; hidden parts count) of `camPairRows`' cam-row counts (`camFittingsOf`, memoised on the holes array + size as
│   │                     camRowIds is); gated: no marked type, no part walked and no `camPairRows` call (pinned); `hasCamPair` for the in-use +1
│   │                     (a stored pair on any part, placed or not); `newCamType` (`Cam fittings`, pack 100, no price), which addCamJoint and the
│   │                     Cam lock preset add in their own edit, never linked; `unmarkedCamNames` names `Cam fittings` in the weight's partial
│   │                     totals when placed pairs have no marked type; tests camHardware.test.ts, store.camHardware.test.ts)
│   │                     its definition, the project once; hidden parts count; where-used lines per STORED holder), hardwareUsedBy, hardwareLinkedBy (fu 668: the holders whose use is a hole-row LINK; the delete refusal then adds `HARDWARE_LINK_REMOVAL`; `HARDWARE_LINK_POINTER` is shown under a part's link lines), holderHardware
│   │                     (STORED arrays, never resolveBoard's copy: live bug c9d5c08), holderPlacements; `linkedCount` (`count × ⌈row.count / (per ?? 1)⌉`, rounded UP per row, fu 666; `linkLineText` adds `, rounded up` only off a multiple; computed
│   │                     HERE ONLY, inv 55's PROHIBITION) and `fromHoles` (the where-used text's ` (N from holes)`); `holderEach` (one holder's per-type each-copy total, typed + linked: Properties' per-copy note); memoised and deep-frozen (a WeakMap per document: PlansSheet and CutList call it directly, no `useMemo`); a link whose row is not on the holder adds nothing and prints no line (fu 671; unreachable past load and `edit()`); a type marked `biscuit` adds ONE derived line `Biscuit joints` (`each` = the biscuit joints' PAIRS of its size over `flatDocument`, `times` 1, after its stored lines; hidden parts and every copy count), `hardwareUsedBy` +1 while that count is > 0; with NO marked type neither `flatDocument` nor `biscuitJoints` is called (pinned), and the count is read now, never stored (biscuits spec §7)
│   │                     butt biscuits (inv 70): face pairs carry `size`, so the Biscuit joints line counts both kinds unchanged; hasBiscuitSlotOf reads
│   │                     biscuitSlots too (BI-R17 for a face slot)
│   ├── boltHardware.ts   boltHardwarePlan(doc, row, faceDim, metric, library = []) (fu 1090; THE Bolt-and-nut hardware plan, no `units`): the bolt length from the row's face dimension (spec §3), the bolt, nut and washer types REUSED when unmarked by exact name, else by name ignoring case (`nameKey`, fu 1094), else the `<name> (n)` form; else the `library` entry (`libraryMatch`, fu 1094), else new (pack 1, price null), the row's links; the unexported `boltLength` is its one length rule. Names come from holeText's boltTypeName / nutTypeName / washerTypeName. Counted only in `hardware.ts` (inv 55). fu 1093 (schema 66): the BOLT type carries `bolt: { size, length }` (a reused undeclared one gains it via `declare`, applied by `withBoltDeclarations`; a type or library entry found by name that declares ANOTHER bolt is skipped, and a minted type never takes such a library entry's name, fu 1096); `boltPick(row, T, size)` and `boltFit(row, T, decl)` (THE fit judgement, inv 55: `'short'` / `'long'` / null, in the declared size's table); `boltRelinkPlan` (the Holes note's `Use X bolts`, store `relinkBolt`). Tests: `boltFit.test.ts`, `store/store.boltLength.test.ts`, `panels/Holes.boltLength.test.tsx`, `boltDeclaration.load.test.ts`.
│   ├── outline.ts        unionOutline + SECTION_EPS, moved from section.ts (re-exported there): the caps' and
│   │                     curvedEdges' boundary of coplanar convex pieces
│   ├── angleWorld.ts     WorldMiter/WorldBevel/WorldChamfer: design miters, bevels, chamfers in world words; angleCutsFor (design →
│   │                     stored via the Properties writers), worldAngles (structural standard forms; null for a part with any `across` cut,
│   │                     ruling T6b), angleRatiosOf (the exact-angle map, `ExactAngles`: slopes by degree value plus each cut's
│   │                     own depth by degree value and run, fu 877 F2; skips a compound miter), ratioFor, sortAngleCuts (the one stored
│   │                     order; the shorter values list first, antisymmetric)
│   ├── taperWorld.ts     Dir/WorldTaper: design tapers in world words; dirToLocal/localToDir (inv 44), worldTapers
│   │                     (stored → design form, structural standard form), taperCutsFor (design → taperCuts, §2.2 rules)
│   ├── bodies.ts         boardBodies (pocket cells clipped by angle cuts), bodyEdges, boardEdges (inv 16; fu 1158 (a): `floorPieces` is THE round floor, one convex piece per `splitPieces` cell with each wall plane tilted along each chord of the quarter round, faces tagged `cove` (`clip` copies it), joined without a crease by `covePair` and skipped by `curvedEdges`' stage 1, left out of `smoothJoins`; `withoutRunOutSlots` takes the part of each body edge inside a run-out step's prism out of a mortised part's edges, the SAME array without one; haunched tenons chunk 2); a haunch strip is ONE extra convex body (inv 48); the geometry key Fu 1099 (b): after every tenon, a WEDGED round tenon's kerf (`roundKerf`: the bottom plane `wedgeDepth` back from the tip, the two kerf sides square to `wedgeSpread`, turned about the axis by `wedgeAngle` through `kerfTheta`, fu 1099 (h); absent angle = the old planes exactly) splits the bodies past the bottom into the two slabs (convex); `roundKerfWood` (memoised) is the kerf's wood, the bodies built with the kerf left uncut less as built — weight's one reader; `geometryKey` keys on `bodyTenons`.
│   │                     carries each angle cut's and hole row's ID because a clipped face names its cut (`BodyFace.cut`) and
│   │                     `bodyMesh` looks it up by id;
│   │                     partGeometry: THE cached reader of both, plus the frozen `holes` (shared, frozen; see per-file rules);
│   │                     curve waste clipped or split (`BodyFace.curve` on chord faces), curvedEdges (BUILT
│   │                     edges, inv 53), edgesOf (THE three-way choice: pocketEdges / curvedEdges / bodyEdges), SMOOTH_EPS; a stopped profile's band and
│   │                     run-out faces tagged `runout: 'lo'|'hi'` and `profileEdge` (profileEdgeName / profileEdgeOf: THE one builder
│   │                     and parser), smoothJoins / runoutSilhouettes (a2); b2: a stop's run-out (`stopRunoutPieces`, after B1's) on faces tagged
│   │                     `BodyFace.stop` (its `runout` is then the path's face-frame END); `BodyFace.overlap`; curvedEdges registers each stopped
│   │                     swept profile in a2's `stopped` map behind an `ownEnd` guard; `sectionSeams` decides a line only where both strips
│   │                     cover it (`coveredBothSides`) and never takes a face away from `bodyEdges`; geometryBoard appends the JOINT views
│   │                     (each built round tenon's, then each built dovetail's square-span view curves; one memoised view per part,
│   │                     `jointViews`), and profileView is the view without them (`jointBases`), so judging a joint never reads its own waste
│   ├── tenons.ts         findTenons
│   ├── cutlist.ts        buildCutList (inv 18) — stock, not remainder; `dovetailMisfits?` (fu 514: one sheet warning from
│   │                     dovetails.ts' decider, absent when none; rows untouched); `boxJointMisfits?` (fu 980, likewise from boxJointMisfits;
│   │                     both grouped by partner through ONE misfitGroups); `dovetailOrphans?`, `boxJointOrphans?` (fu 979, one orphanWarning); `number` (THE row number, display order) and `boardIds`;
│   │                     dovetails (inv 62): setupLines prints one dovetailLine per STORED dovetail (after the finger-set lines, before the
│   │                     square-tenon lines), rowKey appends dovetailSignature only when the part has one, and a row with a fault-free
│   │                     tails dovetail carries `benches` (dovetailBenches; the key absent otherwise)
│   │                     miter slots (splined miters §6): one miterSlotLine per stored slot after the mortises; rowKey appends slotRowSignature
│   │                     (MITER_SLOT_FIELDS multiset, ids ignored) only when the part has one; `splines` (rows: one per EXACT (material, long,
│   │                     width, short), numbered after the last part row; pieces: plain Boards, grain `width`, ids `#spline:<row>.<k>`, isSplinePiece)
│   │                     from splineJoints/splineOf, present only with a spline joint; never in `groups`, never weighed (C7)
│   │                     miter keys (keyed miters §6): `miterKeyCutLines` (keyText.ts) after the slot lines, one `N keys` line per run of equal
│   │                     kerfs at one end (faults kept apart); rowKey appends keyRowSignature (MITER_KEY_FIELDS multiset) only when the part
│   │                     has one; `keys` (rows: one per EXACT (material, base, height, kerf) blank from keyJoints/keyOf, JOINED kerfs only,
│   │                     numbered after the Splines rows; pieces: `height` × `base` × `kerf`, each ceilToTick'd, grain `width`, ids
│   │                     `#key:<row>.<k>`, isKeyPiece), present only with a key joint; weight's fills from weight.ts `jointFills`
│   │                     faceSlotCutLines (inv 70, gated on hasBiscuitSlots): one part line per group of every BISCUIT_SLOT_FIELDS field but `station` plus the
│   │                     kept faults, every centre printed (BB-R21); the row key appends `biscuitSlots:` (exact multiset, ids ignored)
│   │                     loose tenons (inv 71, gated on hasLooseCandidates): `looseTenons` (rows: one per (material, BLANK length, width, thickness),
│   │                     the blank ceilToGrid'd UP, width and thickness exact — grouped by the ROUNDED blank as keysOf does, LT-R4, Ruling 7 —, numbered
│   │                     after the Keys rows; pieces: plain Boards, grain `length`, each ceilToTick'd, ids `#loose:<row>.<k>`, isLooseTenonPiece), from
│   │                     looseTenonJoints/looseTenonOf, present only with a loose joint (never `[]`); never weighed here (weight.ts jointFills); the rows'
│   │                     and pieces' types module-private; cutlist.looseTenons.test.ts
│   │                     wedges (fu 751, gated on hasWedges): `wedges` (rows: one per EXACT blank (material, length, width, fat end) from
│   │                     wedges.ts wedgesOf, numbered after the Loose tenons rows, the line wedgeText.ts' wedgeRowLine; pieces: plain Boards,
│   │                     grain `length`, every size ceilToTick'd, ids `#wedge:<row>.<i>`, isWedgePiece), present only with a built wedged
│   │                     tenon (never `[]`); never weighed here (weight.ts jointFills' wedgeFills); cutlist.wedges.test.ts
│   │                     pegs (fu 1057, gated on pegs.ts hasPins): `pegs` (rows: one per EXACT blank (material, length, section, diameter)
│   │                     from pegsOf, numbered after the Wedges rows, the line pegText.ts' pegRowLine; pieces: plain Boards, grain `length`,
│   │                     every size ceilToTick'd, ids `#peg:<row>.<i>`, isPegPiece), present only with a drawbored joint (never `[]`); never
│   │                     weighed (a bore never enters a body, inv 50, so the peg's wood is the part's own); cutlist.pegs.test.ts
│   │                     plugs (fu 573, gated on plugs.ts hasPlugs): `plugs` (rows only: one per EXACT blank (material, diameter, length) from
│   │                     plugsOf through thinBlock, its pieces DROPPED: plugs are not packed in Buying), numbered after the Pegs rows, the line
│   │                     plugText.ts' plugRowLine; present only with a plugged counterbore (never `[]`); plugs.test.ts
│   │                     the thin-piece blocks (splines, keys, loose tenons, wedges, pegs) have ONE builder, `thinBlock` (fu 1069): collapse
│   │                     by key (first item represents the row), sort by material label then sizes descending then key, number on from `last`,
│   │                     tag the pieces; each block passes a `ThinBlockSpec` (key, sizes, piece blank and grain, name, line, row fields).
│   │                     buildCutList carries ONE running `last` through the five in order, then Plugs (fu 573, rows only). A sixth block is a spec, not a copy of the loop
│   ├── depthField.ts     buildDepthField (inv 20)
│   ├── diagram.ts        buildDiagrams (a dipping pair's groove band, and the width view's SECOND band below the floor line, fu 599 R11), one view per (face, from); per view `holes` (circles down the axis), `holeSides`
│   │                     FAR-SIDE COUNTERBORE (fu 572): `DiagramHoleSide.exit` {h, v, mouth} (the far face over min(reach, depth), ±R₂; drawn stepped), the far view's hole `headR`
│   │                     the band fallback opens its thickness view beside the tenon fallback, BEFORE the hole and curve passes (R9)
│   │                     an entering bore's side band starts on the cut plane (a quad; aprons inv 50)
│   │                     DRAWBORE PINS (fu 1105, diagram pins spec §4): `pinHoles(stored)` (drawbore.ts, the ONE gather; called only when a
│   │                     tenon or mortise is pinned) joins the hole passes as `DrawnRow`s keyed `pin:<id>`, opening its ENTRY face's view
│   │                     (`h.axis`, `dir`) like a row; circles and depth boxes as a row's; no note (pass 3 reads `board.holes` only)
│   │                     a REAMED bore's mouth or exit that is not a circle (tilted, or entering a cut; fu 1099 (f)): ringEllipse, the exact
│   │                     conic through the true ring (holeRing, slid by slideToCut), DiagramHole.eh/ev its centre off the mark (PartDiagram
│   │                     draws about it); straight and square-on-a-face reamed holes unchanged
│   │                     DiagramHole.headR / DiagramHoleSide.head: a concentric head circle and a stepped or tapered side band (headless diagrams unchanged)
│   │                     DiagramHoleSide.gap: a cam pair's bolt band ends on the cam's circle and the cam's wall breaks over it (mates from
│   │                     partGeometry's holes; an unpaired band unchanged; PartDiagram.tsx draws the gap)
│   │                     DiagramHoleSide.breaks (fu 1122 D6, inv 50): a crossed pin's band over its cavity (`cavitySpan`), a crossed socket's over the pin (`boreSpan` on `coneSilhouettes`), axial per wall, never beside `gap`; read from partGeometry(stored) only when the part has a pin; PartDiagram.tsx `cutWalls` draws each wall without them (box and slanted quad alike)
│   │                     ({axis, bottomAt}: dashed depth boxes across it) and `holeNotes` ({row, text}: bench lines), in THREE
│   │                     passes — every row's entry view opened first, then circles and sides, notes last in STORED row order (chunk 2 R3);
│   │                     per view `curves` (waste polygons, hatched), `curveLines` (sharp-vertex lines, only on a face
│   │                     the vertex lies on) and `curveNotes` (`curveLineEntries`); a curve opens its through face's min view only when
│   │                     neither side exists, AFTER holes' entry views; per view `tenons` (DiagramTenon: end, diameter, shoulder, and
│   │                     `tip` — each side's station at the miter plane — on a mitered end's side views; round tenons §8; and on a WEDGED
│   │                     tenon `kerf`, fu 1099 (i), tenonKerf: the end view's two wall chords to the radius at the kerf bottom, a side
│   │                     view's hidden outline [bottom, low edge, high edge] (KERF_EDGE_POINTS on a taper), each edge stopping at a
│   │                     mitered end where its reach point meets the plane, left out when that passes the bottom; PartDiagram.tsx strokes
│   │                     them solid on an end view, dashed `cutlist-diagram-kerf` on a side view); per view `rectTenons` (fu 1104, rect tenon diagram
│   │                     spec §4, `rectTenonLines`, module-private `DiagramRectTenon {end, lines, hidden?}`: polylines from `rectTenons.ts`' planes;
│   │                     the end view's section ring, haunch strip and kerf walls clipped to the ring; a side view's slice at the tenon's centre
│   │                     in depth: shoulder, cheeks, a thickness view's haunch step and kerf slots, a width view's kerf bottoms hidden;
│   │                     each built rect tenon opens its end view, as a round one does): built tenons
│   │                     only, on their own end view and every side view (a tenoned part with no side view opens thickness/min); a
│   │                     tenon's square-span view curves are never drawn as curves; an angle cut's wedge through wedgeOn (a single-slope
│   │                     cut the old expression; a COMPOUND one, inv 59, through compoundWedges: both cross faces, each side's polygon on
│   │                     its own face, a face's min view — else its max — opened when neither exists; fu 472)
│   │                     a face biscuit slot's HTML note (faceBiscuitNote) under its own face's view when open, else the first view (BB-R9); it opens no view
│   │                     OPENINGS (fu 1154 (e), opening dimensions spec D1–D7): `DiagramView.openings?` (`DiagramOpening`: box from each min end, three runs per axis), a cut-out's, handhold's or pocket's read only through `cutoutFields`/`handholdFields` (`openingBox`, strictly inside the face) in a view drawing its waste; PartDiagram.tsx `openingLeader` appends one row and one column after every existing leader; no depth (a pocket's stays in its bench line, D3)
│   ├── nesting.ts        buildNesting, shelf FFD; formatDims (invs 19, 22, 23); packOnto (by-the-piece boards,
│                         grain locked, largest size opened first) and grainFootprint
│   ├── materials.ts      custom materials (inv 49): validateCustomMaterial(s), mintMaterialId, MaterialCatalog — Fu 1099 (b): a round tenon's `wedgeMaterial` is a use (parts and Shapes). fu 1232 (b): `woodIds` (what a spline, key, loose tenon or wedge may be made of: no glass), `hasGlass` (whether Refine is offered it); glass.test.ts.
│   │                     catalogOf(doc) (built-ins + doc.materials, memoised on the array) / builtInCatalog; materialUses (band
│   │                     types' solid materials included, inv 54; a miter slot's spline `material` too, on a part, a definition's board and a shape: through splines, inv 49),
│   │                     pruneMaterials, upsertMaterials (same object when unchanged), pickerLibrary (one label per picker)
│   ├── align.ts          align and space evenly (align spec): AlignItem, alignDeltas (to the item selected first), distributeDeltas
│   │                     (equal gaps, outer two fixed, inner placed from the first), pitchDeltas (fu 535: equal centres, ordered by centre, inner centres from the
│   │                     first's; refused on an overlap), AlignTarget / guideCoordinate / targetCoordinate / alignToDeltas (fu 534: the floor (Y only), a typed
│   │                     value or a guide's coordinate; every item moves), spacedDeltas (fu 536: a typed gap by min order or pitch by centre
│   │                     order, from the LOWEST item; a pitch overlap refused), itemExtents (partsBounds, leaned); alignText.ts the copy (→ units since fu 534: guide labels)
│   ├── stretch.ts        THE stretch decider (inv 64): stretchPlan(doc, ids, axis, size, line) → StretchPlan | { refused } | null (the
│   │                     size, the line strictly inside, the no-op; the top-down walk: stays / moves whole / spans, a spanning assembly
│   │                     descended, a spanning part through stretchPart per occurrence; on a shrink a MOVES node with min < s + |δ| refuses
│   │                     inRemovedBand, the line included, Rulings 7 and 9; writeBackParts keepWorld, then ONE translateItems
│   │                     over the moved paths deduped by itemKey — `moves` counts occurrences, Ruling 4; the copies post-condition over
│   │                     every worldParts occurrence within 1e-9, then cornerPlan's link post-condition); nearlyEqual; the preview and the
│   │                     store both call it. No → units edge
│   ├── stretchPart.ts    THE spanning-part stretch (inv 64): stretchPart(b, k, s, δ, units) → Board | { refused } — `d` from axisDimensions,
│   │                     the far end endFacing(b, k, 1), the band [u, u] (grow) or the removed wood (shrink); refusals in order: thickness,
│   │                     lean, compound, too short, finger sets, dovetails (Ruling 1: corner joints first), cuts (stretchCut), angle cuts,
│   │                     holes, curves, curves-and-stopped-profiles (fu 550), profiles (per station), round tenons; prisms along `d` (throughOf === d,
│   │                     curve through === d) pass unchanged (Ruling 2); near / far features through rebaseAngleCuts / rebaseHoles /
│   │                     rebaseCurves / rebaseProfiles, one feature at a time; a hole row the line runs between re-laid at its pitch (`relay`, fu 546;
│   │                     off its lattice `offPitch`, past HOLE_COUNT_MAX `rowTooLong`; `StretchPlan.rows` lists re-laid counts for the preview); a
│   │                     dovetail along J kept as stored (fu 547; `dovetailsTooNarrow` if the result faults it; stretchPlan's mate gate); a finger set along J the line
│   │                     crosses re-laid by boxJoints.ts' relaidFingerCuts (fu 547 residue; its cuts out of the stretchCut pass; both dims, a shrink
│   │                     out of the span refuse; stretchPlan keeps every fingerCorners corner of a grown part paired). A TYPE-only `Units` (no → units edge)
│   │                     a SPANNING part with face biscuit slots refuses whole (biscuitSlotsAcross, inv 70); a part wholly on one side moves with them
│   ├── stretchText.ts    THE stretch words (→ units: it prints lengths): the refusals (STRETCH_LINE_INSIDE, STRETCH_SIZE_POSITIVE, thicker,
│   │                     leansText, compoundText, crosses, boxJointsAcross, dovetailsAcross, tenonCentred, curvesAndStopped, tooShort,
│   │                     copiesDiffer, linkDiffers, inRemovedBand; fu 546 offPitch, rowTooLong; fu 547 dovetailMateStays, dovetailsTooNarrow; its residue boxJointMateStays, boxJointsTooShort, boxJointsOdd), the panel's words (STRETCH_HEADING, STRETCH_AT, AXIS_LABEL, FROM_WORD, STRETCH_MIDDLE,
│   │                     STRETCH_GO, STRETCH_CANCEL; STRETCH_PART_HEADING `Stretch` for one part, fu 545) and previewText (`<from> → <to>: grows <names> · moves <n> · <m> stay`,
│   │                     the two counts left off when both are 0: one part, fu 545 C5)
│   ├── stretchFixtures.ts TEST-ONLY (never import it from a module): the 48 × 30 × 24 apron table (mortises stored from either end, tenon
│   │                     cheeks), the same table with its end frames as two placements of one definition, `placedTable` (the table as
│   │                     ONE placement, turned 90 or mirrored), `bookcase` (pin rows full-height or short, dadoed shelves, plywood back),
│   │                     `dovetailedDrawer` (dovetailPlan's drawer, planned), `boxJointedDrawer` (the same boards, boxJointPlan'd; fu 547 residue,
│   │                     `stretchBoxJoints.test.ts`) and `placedChiral`; every number dyadic
│   ├── views.ts          saved views (saved views spec §2): `rekeyViews(doc, rekey, lift)` applies an edit's item-path re-key (and a dissolved
│   │                     assembly's `lift`) to every view's `hidden`, in the SAME edit as the live `hiddenIds`; `validateViews` is in document.ts (schema 29)
│   ├── dimAnchors.ts     `anchorsOf`, every anchor of a placed dimension, an angle's corner included: a leaf (fu 1204; angleDims.test.ts)
│   ├── placedDims.ts     THE placed-dimensions home (inv 65, fu 253): angles `angleOf`, `angleText`, their notes (fu 1204); `dimensionViews` / `printView` (which Plans view one prints in, fu 615), `skewNote` (fu 617), `resolveAnchor` (the ONE anchor→world reader; `frac` scales the part's CURRENT
│   │                     `geometryBoard` size, `local` keeps its station, both through `toWorld`; a missing part → null = detached), `anchorFor` (the ONE
│   │                     snap point→anchor converter, by geometry within `DIM_EPS`; `DimAnchor | null`, null for a board point whose part is gone),
│   │                     `dimensionValue`, `dimensionAxis` (D's decider: the locked axis, else the one differing axis, else the 'Lock an axis' refusal;
│   │                     also refuses a level pair, `The two points are level along X.`; `App`'s D handler shows either as the tape notice), `rekeyDimensions` (Group/Ungroup, same edit as `rekeyViews`), `turnDimensions` (ruling 17, fu 629: run in the store's ONE `edit()`, remaps a dimension's world axis when BOTH ends' parts remap it alike (one part, or two turned together); returns `after` itself when nothing changed), `placedDimLines` (the sheet's
│   │                     per-view lines `{ id, from, to, a, b, label }`, the label assembled HERE, inv 19) and `detachedNote`. → units (`formatLengthBare`,
│   │                     for the sheet's labels alone). `validateDimensions` is in document.ts (schema 33)
│   ├── labels.ts         THE part-label home (part labels): LABEL_STOCKS (Avery 5160–5164, L7159–L7165: v1's four exact, fu 528's seven derived), defaultStock (by id), the typed stock (fu 528: CustomGeometry in inches, customStock, toCustom, geometryOf, customFault the ONE decider, customFontPt, CUSTOM_MIN_SIZE),
│   │                     stockCells, cellBox, labelsOf (one PartLabel per piece, from buildCutList; a banded piece's `finished` line from its own board, fu 531; fu 563: after a glued part's sticker, one per piece of its glue-up from `buildPurchase`'s `glueUps` out array, keyed by the root part via `glueStripPart`), hardwareLabelsOf (fu 531: one HardwareLabel per type from hardwareTotals), isHardwareLabel, pagesOf (generic; startAt) (→ units)
│   ├── weight.ts         THE weight home (inv 63): woodVolume (boardBodies volumes, memoised on PartGeometry), stripVolume, coreWeight, Fu 1099 (b): `wedgeFills` adds a round tenon's kerf wood (`roundKerfWood`) to the restoring fill and moves it to a picked wedge wood.
│   │                     stripWeight, fillDelta (a JOINED slot's spline-material delta per part from `splineFills`: `vol·(ρ_spline − ρ_part)`; an empty one (`material: null`, fu 794/809) `−vol·ρ_part`; no density: off at the part's density, the material named in `missing`; inv 63), jointFills (THE fills source for the cut list, weightOf and selectionWeight: splineFills (gated on a miter OR face slot, fu 835), then keyedMiters' keyFills, then looseTenons' looseFills (gated on hasLooseCandidates; inv 71's equal-volume swap), then the private wedgeFills (fu 751, gated on hasWedges: ONE empty fill of NEGATIVE volume per wedged part, `-(woodVolume(unwedged(b)) - woodVolume(b))`, so the part weighs exactly its unwedged twin; every fills reader is linear in volume), JOINED per part, each gated on its feature), weightOf / selectionWeight (WeightSummary); stockWeights (fu 996: Buying's total, the ONE sum of the stock bought, no-density materials named); stockWeight (fu 995: the stock BOUGHT, `buildPurchase`'s `bought` volume at the catalog density; Buying's As bought note its only reader); weightByMaterial (fu 524, Buying: weightOf split by material, the same terms, null where no density; the known values sum to weightOf and the nulls are its unweighed); tipDensities (fu 525: the tip check's ONE density read; per grounded part, null unless two or more distinct, all-known densities); the HARDWARE term (fu 522): hardwareWeight (Σ `total × weight` over hardware.ts' hardwareTotals of the STORED doc, never a flat one; a type in use with no weight and an unmarked biscuit size (`unmarkedBiscuitNames`) and placed cam pairs with no marked cam type (`unmarkedCamNames`, fu 600) named in `WeightSummary.unweighedHardware`; a Domino- or dowel-marked type never weighed, never named; a cam-marked type IS weighed), selectionHardwareWeight (hardware.ts' selectionHardware, weighed alike), withHardware (wood + hardware, the two lists kept apart; the cut list's project line, Plans and Properties add it, `CutList.pounds` and Buying stay wood); numbers only (no → units)
│   ├── projectPrices.ts  THE home of a project's own prices (fu 265, schema 79, inv 49): validProjectPrice, priceableMaterial, validatePrices (the loader's: drop malformed, unknown, later duplicates), PROJECT_PRICE_REFUSED / PROJECT_PRICE_NO_MATERIAL (the store's refusals), projectPriceOf, projectShop (the ONE place they enter Buying: the browser's shop with each applying price swapped in, the SAME object when the project has none; an unsized price applies only where the browser buys that way, per bd ft or per sheet; a SIZED one, fu 1136 (a), schema 81, into every piece-bought stock entry of that size), the size rule pieceSizeKey / sameSize (as the stock table reads it, 1/64"), piecePriceOf, pricedSizes, pieceSizeRefusal (the store's sized refusal, its words module-private), and the words: projectPriceLabel, browserPricePlaceholder, projectPriceNote, piecePriceLabel, browserPiecePlaceholder, piecePriceNotes (→ units)
│   ├── purchase.ts       (fu 265: buildPurchase prices through `projectShop(browserShop, doc.prices, …)` and puts each priced entry's `projectPriceNote` first in its notes) (by the piece: the cheapest of a plan per preferred opener when priced, fu 269) mergeShop(fresh, saved, changed, surfacingChanged, currencyChanged) (fu 1033: Save-time merge of the shop onto what is stored now; fu 1027: the table is this Save's only when changed; fu 270: the currency likewise, dollars stored as nothing), ShopSettings + defaultShop/validateShop (browser-level prices; fu 270: `currency`, an ISO code kept when `isCurrencyCode`, else dropped to dollars and reported on `currencyOk`; every Buying price prints through `formatMoney(cost, currency)`; built-in AND custom-shaped ids
│   │                     validated by kind; a top-level `extra` folded back on read); buildPurchase (its optional `bought` map, fu 995: the stock volume each material's lines buy; the purchase itself unchanged): the cut
│                         list's Buying section (bd ft × waste, packed boards swapped down to the cheapest size
│                         that still holds them — a heuristic, sheets × price), every string built here (→ units); rough board-foot materials (fu 271; `MaterialBuying`'s `rough?: false`, absent = on, kept by `validateShop`) buy in rough sizes from the SHOP's table (fu 1027: `ShopSettings.surfacing`, absent = `STANDARD_SURFACING`, fu 271's seven; `RoughSize`; `surfacingFault` the ONE rule, read by `validateShop` and the dialog (fu 1050: a bought thickness is the same as another that READS the same at the table's 1/64"; the fault names its rows in the order given; a damaged table alone is `validateShop`'s `surfacingOk: false`, the adapter's `surfacingReadFailed`, so the prices are not reported unread); `roughName` 4/4 / 7/4 / a length; the module-private `surfacingOf` sorts it, `roughFor` picks the first row by bought thickness whose planed thickness holds the part, and `isRough`): lines read `Walnut — 4/4 (5/8", 3/4" parts): buy …`, classes and volumes are decided per board by its own exact thickness (a group may feed two class lines), a thin piece (spline, key, loose tenon) folds into the class line that holds it and has its own line `Walnut 4/4 — 1/8" splines` only when its material has no class line that can host it, and past what the table's thickest-planing row yields is priced at its own thickness with a note;
│                         glue-ups (fu 268): gluePlan (N equal strips, the project's `stock.glueWidth` / `glueLength`, fu 557, passed as `GlueAllowances`; the thickness needing the fewest, ≤ GLUE_MAX_STRIPS, fu 564, its `others` the other thicknesses' fewest; `byThePiece` prices the material's whole purchase per option via `packMaterial` and takes a strictly cheaper one when both are priced, fu 558) ONLY where a part's
│                         reason is `too wide` and it is not an edging strip; glueStripPart (the `#glue:` id → its part)
│                         in place of planing (fu 558 second half): a part placed on a board at `t` (not edging, a thin piece or an end-grain
│                         stand-in, `place(…, standIn)`) gets `gluePlan(…, below = t)`'s plans as options, the BOARD its default pick; the same
│                         price loop decides; the note `… — cheaper than planing <t> stock` (`inPlaceTexts`)
│                         the joint switch (fu 558 second half, final review I2): after the one-at-a-time pass, thinnest first, every
│                         glued entry offering a pick at `u` moves there together, kept only if both priced and strictly cheaper
│                         face lamination (fu 559): laminatePlan (private; ONLY where the reason is `too thick`, under the strips' gate) — N equal
│                         layers of one stock thickness, the glue allowances on length and width, N the fewest whose stack is `thickEnough`
│                         (≤ GLUE_MAX_STRIPS); default the least to plane off, a tie to fewer layers; the same `GluePlan` shape, so it joins the
│                         fu 558 price loop; layers carry the `#glue:` tag; refusals `too long` / `too wide` / `too many` to laminate
│                         scarf joints (fu 560): scarfPlan (private; ONLY where the reason is `too long`, the same gate) — N equal pieces
│                         end to end at SCARF_SLOPE 1:8 (lap 8 × the PART's thickness; pieces planed to it), together the part + one
│                         `glueLength` + every lap, `W + glueWidth` wide; N the fewest fitting the longest wide-enough size (≤ GLUE_MAX_STRIPS;
│                         a middle piece holds two laps); default fewest pieces, a tie to the thinner; the fu 558 price loop; refusals
│                         `too wide` / `too many` to scarf
│                         end grain (fu 561, 274): `byThePiece`'s placement is `place(part)`; an end-grain part becomes long-grain STAND-INS:
│                         a block (`<id>#glue:1`, the short face side on the thickness, height + END_GRAIN_ALLOWANCE 1/4") when a board
│                         holds it, else 1..K panels (`<id>#glue:p<k>`) for the two-glue-up method — N strips ⌈(short + glueWidth)/t⌉ of
│                         `T + 1/4"`, the panel `long + glueWidth` wide; t the thickest ≤ a strip's width else the thinnest, K the fewest
│                         `buyable` (a board, or the strip glue-up); `place` buys them; panel strips carry two tags, so `CutList.tsx` walks
│                         `glueStripPart` back to a numbered id
│                         splines (splined miters §6): `list.splines.pieces` are packed with their material's parts by the piece (a row's
│                         note said once); board-foot FOLDS each thickness into the thinnest group line of the material at least as thick (`<group> with the <t> splines`, fu 786; a thickness no group supplies keeps its own line), sheet buys them on their own line per thickness (`<material> — <t> splines`, its own nesting)
│                         keys (keyed miters §6): `list.keys.pieces` the same way, after the splines (`<material> — <t> keys`, layout key `keys|<t>`);
│                         a key-only material gets its own entry; a spline or key piece (`thinPiece`) is never glued up
│                         loose tenons (inv 71): `list.looseTenons.pieces` the same way, after the keys (`looseTenonStockLabel`, layout kind `loose`;
│                         always a group's material, part A's); a loose piece is a `thinPiece` (never glued up, its row's note said once) and takes the
│                         parts' plain planing note (copy review fu 906)
│                         wedges (fu 751): `list.wedges.pieces` the same way, after the loose tenons (`wedgeStockLabel`, layout kind `wedges`;
│                         the wedged part's material; folded into rough lumber as `the <T> wedges`); a wedge piece is a `thinPiece` and takes
│                         its own planing note, wedgePlaneNote, said once per row
│   ├── snapPoints.ts     board/cut/guide snap points (and sameSnapPoint, here because the store needs it), towardFor, offsetPoint (inv 26); toWorld (then the lean) and its
│   │                     FAR-SIDE COUNTERBORE (fu 572): a far floor-centre `face-center` offered on the axis `exit.reach` in from the far face; heads that meet (fu 1091) offer only the step's centre at `headsMeet`'s `at`, none without a step
│   │                     a counterbore adds its floor centre (inv 50)
│   │                     inverse fromWorld (exact for an unleaned part; ~1e-15 through a lean); a leaning part's lattice is built and stockProbe-filtered pre-lean, then mapped;
│   │                     hole centres ('face-center', entry
│   │                     and through exit); stockProbe treats a hole's mouth as air (inv 16's exception), a plugged counterbore as wood (`airHoles`, fu 1100 (e)); b2: each swept stop offers its
│   │                     section's two junction points on the stop plane as `'corner'`s (Q25, from `sweptStops`); a BUILT dovetail offers its
│   │                     drawn socket corners as `'corner'`s (dovetailCorners, fu 870: floor and inside-face corners too; deduped against the
│   │                     lattice; the sockets are air to stockProbe; a half-blind pin's wide corners on its LAP PLANE, nothing on its unbroken
│   │                     outside face)
│   │                     BUTT BISCUITS: a face slot's mouth corners and centre (`face-center`), a faulted one's clipped mouth ends, never floor or arc points;
│   │                     preLeanSnapPoints' early return also requires !hasBiscuitSlots (BB-R10)
│   │                     BAND TYPES (fu 783): `snapPointsFor`/`boardSnapPoints(board, bandTypes?)` pass the document's band types to the four in-stock
│   │                     deciders (mortise, miter slot, face slot, kerf), as the drawing does; callers (TapeTool, moveCandidates, store `dropHeldIfGone`) pass `doc.bandTypes`; pinned by snapPoints.bandTypes.test.ts and store/heldBandTypes.test.ts
│   ├── lineModel.ts      construction lines, round 2 (schema 32) — the LEAF both `document.ts` (`validateGuides`) and `snapPoints.ts` import: Vec3, `NewLine` (`{ at; axis }` | `{ at; to }`),
│   │                     `lineThrough(a, b)` (the one two-point decider: null when equal, an AXIS line when exactly axis-parallel, else oblique), `sameNewLine`
│   │                     (an exact unordered pair for oblique), `canonicalLine`/`sameLine`, `newLineOf`; `snapPoints.ts` re-exports it (no → units)
│   ├── lineFaces.ts      where a line meets a part's surface (round 2 §3): `lineFaceHits(line, board)` (Cyrus–Beck on `worldBodies`; an entry or exit kept only
│   │                     where `FACE_PROBE` along the line is in none of the part's bodies; a hit in a bore dropped by `holes.ts` `insideHole` over `airHoles` (a plug is wood, fu 1100 (e)); an axis line on
│   │                     a face square to it ASSIGNS the plane's constant, inv 25), `lineFaceCandidates(guides, boards, extent)` (memoised by the callers on `doc`),
│   │                     `keepsCandidate(section, p)` (inv 51). Owner: the line, the part on `board` (inv 24, 26). Perf guard `lineFacePerf.test.ts` (no → units)
│   ├── capSnaps.ts       section cap snap points (fu 349, cap snaps spec; invs 24, 51): `sectionSnapPointsFor(board, section, bandTypes?)` is `snapPointsFor`
│   │                     and then the cap's own points: each `partGeometry(b).edges` segment and each mortise's drawn rings (and, square-ended, walls;
│   │                     a step's too) crossing the plane, board-local at the plane's coordinate, kept only at a CORNER of `sectionCaps`' outline (a
│   │                     vertex where it turns), the section axis ASSIGNED `s.at`; a square headless bore's centre cut across it (`face-center`). None on a
│   │                     leaning part. Deduped against the lattice. Tests capSnaps.test.ts, perf guard capSnaps.perf.test.ts, store store.capSnaps.test.ts (no → units).
│   │                     Also a stored glue-up's SEAM points, section on or off (fu 1075, seam snaps spec): per seam plane, a corner where a drawn sharp line
│   │                     crosses the seam at a turn (matched to the slice vertex within OUTLINE_EPS, the drawn point offered) or at an open end (an end
│   │                     band), an edge-mid at each straight run between two; part-local, cached on the frozen `glueSeams` array (WeakMap); `toWorld` (lean
│   │                     included); deduped. Tests seamSnaps.test.ts, store store.seamSnaps.test.ts. Imports glueSeams.ts (one more madge cycle, 312 to 313)
│   ├── planLines.ts      `planLines(lines, view, bounds)`: the Plans sheet's construction lines (round 2 §6): each line projected into a view and clipped to the
│   │                     drawing's `bounds`; an end-on line draws nothing; pure, no → units
│   ├── row.ts            rowLayout (gap/pitch/fit-across; refusal CODES; no rounding, inv 25)
│   ├── generated.ts      DESIGN_SCHEMA (part + direction + vec3 in `$defs`; the four angle kinds in ONE `angles` item: the API's grammar cap), parseDesign, designToDocument (assemblies → a TREE;
│   │                     `Authored` maps flat names back to what the model wrote; MAX_MAGNITUDE re-exported from geometry.ts); convertPart's keptFrame (THE frame decision,
│   │                     inv 56: curves/carried profiles always keep; holes, bands and/or authored profiles by the rank + thickness rule) and restoreHoles (the exact-row swap; the original order when every row is restored);
│   │                     AI-bands: `vec3` now in `$defs` too (fu 322), WorldBand, edgingKeys (THE `edging` enum: veneer, type ids, `solid <id>`),
│   │                     parseDesign checks edging, designToDocument mints band types once (bandWorld) and always sets `bandTypes`;
│   │                     a curved ORIGINAL's bands are carried, its model bands ignored (bandsCarried: PartCarry.hadCurves, AI-curves B1); RejectedPart reason `'band'`;
│   │                     AI-profiles: WorldAngle (the wire `angles` item), parseDesign splits it into the internal tapers/miters/bevels/chamfers
│   │                     (a wrong count → TS-only angleFaults, the part rejected 'taper' or 'angle'), toWireDesign (THE serialiser for
│   │                     refineMessage and the estimate: angles merged, TS-only fields dropped); WorldProfile, profiles converted via profileWorld
│   │                     (RejectedPart reason `'profile'`) unless carried (profilesCarried: PartCarry.hadCurves or a two-side run, AI-curves B1); restoreProfiles (the exact-entry
│   │                     swap, only in a kept frame; also matches an echo on the ORIGINAL part, Ruling 10; original order when all restored);
│   │                     keptFrame keeps unconditionally only for carried curves, carried profiles or carried bands (AI-curves B2; a thickness TIED
│   │                     with another side stays smallest on that axis, fu 429, inv 56);
│   │                     AI-curves (fu 363): WorldCurve (`arch`/`bow`/`corner` kinds of `angles`, ANGLE_COUNTS; a wrong count → isCurveFault, reason
│   │                     `'curve'`, after a taper fault, before `'angle'`), GeneratedPart.curves (TS-only), toWireDesign writes them after the
│   │                     chamfers; convertPart converts them through curveWorld (after holes, before bands; carried ones copied, the model's
│   │                     ignored), restoreCurves (the exact-entry swap, only in a kept frame; an original-part match too, never for a
│   │                     bow, B6); PartCarry.originalCurves / hadCurves
│   ├── roleLinks.ts      linkByRole: role + sameShared classes → linksToShapes (inv 45); tries the part, its turns, then
│   │                     mirrorCandidates (the part and each turn candidate through mirrorFeatures, turn kept, flagged; none when
│   │                     rect cuts do not survive two mirrors exactly), each put in the representative's order (inOrderOf); only when
│   │                     none matches exactly, the same candidates settled onto the representative's hole rows (`settledOnto`,
│   │                     fu 877 F1: station and inset within EPS, all else equal; paired by nearness, the rep's numbers, own ids); a mirror
│   │                     candidate left in no shared Shape is restored to the original part;
│   │                     a hardware link's `row` is re-pointed with its row (`relinked`; a turned candidate's rows re-stored one by
│   │                     one, `followRows`, so a link follows its ROW, never its id; inv 45; a linked row not found refuses the turn
│   │                     candidate, fu 669 — exported for its test);
│                     turnCandidates (other quarter turns keeping the world box and grain axis; every kind re-stored via taperWorld/angleWorld; none
│                     for rectangular cuts or a cut either cannot describe), alignedTo (adopts the representative's angle-cut, hole-row and profile ids; profiles matched by sameProfile in stored order; tenon and dovetail ids when sameTenon / sameDovetail match in canonical order); a HOLED part is turned too (re-stored via worldHoles/holeRowsFor with an exact set, inv 56), a BANDED part (re-stored on the same world edges via worldBands/bandsFor, AI-bands), and a PROFILED part (re-stored via worldProfiles/profilesFor with an exact set and `known`, AI-profiles), and an ARCHED part, with profiles and bands too since fu 634 (re-stored via worldCurves/curvesFor with an exact set and `known` from archStations, AI-curves B4; alignedTo re-keys curve ids too); none for a two-side run (twoSideRun), or carried curves
│   ├── assemblyChecks.ts distinctParts, distinctPartsViolation, collapseViolations (one report
│   │                     per authored fault; "fix the assembly" only for overlaps; hole-, band-, profile- and curve-faults keyed by message)
│   ├── featureCarry.ts   carryFromOriginal (Refine carries curves no world form expresses — curvesCarried; originalCurves and hadCurves for every curved part —, the profiles of a part with curves or a two-side run, a CURVED part's bands, every banded part's cornerRule and hardware onto (holes, a plain part's bands and other profiles are authored, invs 50, 54, 53; originalProfiles feeds the exact-entry map) returned parts by flat name, in the
│   │                     ORIGINAL frame; replaced carryGrain; inv 56), carriesProfiles (the carried-profiles predicate, read on an ORIGINAL board only: curves or a run on two sides), twoSideRun (a stored-board test),
│   │                     carriedFeatures(original) (the carried decision on the ORIGINAL, AI-curves B10: the flat names whose curves, profiles and bands are carried; run.ts
│   │                     computes it once per Refine for preexisting; carryText and designDiff read it; CarriedFeatures, NONE_CARRIED), carriedAmong (the same over some flat parts: Refine's kept ones),
│   │                     curvesCarriedBy/profilesCarriedBy/bandsCarriedBy (the PartCarry predicates convertPart stores by), carriedInResult(authored, kept) (an ATTEMPT's carried set:
│   │                     the design's carry by stored id through `authored`, so a new placement or a deduped name is covered; final review I1), featuredKinds (the carry gate), carriedKinds (what the model never sees: curves only when curvesCarried, bands only on a curved part, profiles only when carriesProfiles), hasFrameFeatures, featureTurned ('feature-turned', fed to the
│   │                     repair loop via EvaluateOpts.extraFaults)
│   ├── carryText.ts      kindsText, carriedView (a part's counts as carriedKinds sees them; an optional `kinds`, carriedSummary passing the ORIGINAL's), featuredNote (the USER-turn note in refineMessage), carriedSummary (RefineOutcome.carried {notKept, check}, computed
│   │                     plain-to-plain BEFORE runJoinery; shown in full by RefineDialog; faultKeys(b, doc, kinds) counts curve, profile (profileFaultKinds) and band faults only for a kind in `kinds`, the ORIGINAL's carriedKinds)
│   ├── refineDesign.ts   documentToDesign (Refine's input + refusals, incl. 'taper-form'/'angle-form', 'lean-assembly' — and 'lean-joint' from refine.ts' plainForRefine —; kept leaning parts skipped by boxes() and the pre-checks; designToDocument's `kept` opt drops a reused kept name (`replaced`) and puts the kept records first, no floor shift while kept, inv 56; definitions normalised; pre-checks judge a
│   │                     featured part in its own frame, inOwnFrame; bands via worldBands, a curved part's shown as []; profiles via worldProfiles, a curved or two-side part's shown as []; curves via worldCurves, a carried part's shown as []), designValues (exact values kept, profile and curve numbers included; angles via the exact-angle map), definitionCorner
│   ├── designDiff.ts     diffDesigns — what a refine changed, by flat display name (→ units); taperLines/angleLines (kind `angle`;
│   │                     a bevel placed by face AND long point); holeLines (a same-looking add+remove pair is one "moved" line); bandLines (kind `bands`: edging added/removed/now <type> per world edge,
│   │                     type names from the AFTER document); profileLines (kind `profiles`: added/removed/`now …` for size, fillet, depth, facing
│   │                     and run, matched on raw edge directions and kind; a stop that stays stopped judged by its STORED ends, Ruling 14); curveChangeLines
│   │                     (kind `curves`, AI-curves §5.1: an arch, notch, bow or rounded corner added/removed/`now …`, matched by kind and raw dirs in
│   │                     order; a span line by Ruling 14's rule; a notch that stays a notch omits its rise; cornerName); band, profile and curve lines gated
│   │                     on carriedFeatures(before) (B10);
│   │                     matched on raw directions, worded through shopWords in each side's own frame fu 1078: `holeLines` names a blind row's flipped point (`now pointed` / `now flat-bottomed`). fu 1081: `now brad point`, an added row `…, brad point`; a move never matches rows of different bottoms.
│   ├── shopWords.ts      directions in shop words for a PERSON (no → units): faceWord (top/bottom; inside/outside toward the
│   │                     frame's centre — a placement's own parts, else the piece; centred → left/right/front/back, +z the
│   │                     front), endWord (absolute), facesText, centreOf (shop-words spec)
│   ├── designCheck.ts    checkDesign; addedOverlaps (fu 704, 1004 (e): the parts an ADDED part runs into, the check's own overlaps; read by Add apron's and Add stretcher's notes); worldSolids, the ONE world-solid mapping (invs 38, 39); partMass and the body overlap
│   │                     isHeld: HELD WITHOUT ME (D6, R8a) in (a) and (c)'s side lap, N1-d's joint guard in (d) (R8b, T7g amended), `innerTop` (the cleat under a top); groundedSet takes a second skip; inv 39
│   │                     `partners`/`joint` from tenonJoints AND dowelJoints AND mortiseJoints AND splineJoints AND biscuitJoints AND keyJoints AND looseTenonJoints AND camJoint.ts' camJoints (inv 39 (d), the seventh kind `loose` gated on hasLooseCandidates, inv 71; the eighth, the cam joint, fu 605, world ids mapped to indices by id, gated on a stored cam pair; built when any of them; tenon-only paths gated on anyTenon; a slot's kept faults as `slot-fault`, one per slot and kind, after every other check, inv 68; a kerf's as `key-fault`, after the slot faults, inv 69, gated on anyKey)
│   │                     for angled parts (fu 302/303); jointViolations (the model-facing `angle-joint` fault);
│   │                     contactRegions / contactSolids / isAngled: the checks' flat-wood-only reader (invs 38, 48), contactSolids and bodiesCollide read by housings.ts too (fu 1240); leaning parts
│   │                     (inv 39, 57): LeanView (floor / rests / unlevelled / feet), the `Level the ends` hint; TOUCH and REST_AREA
│   │                     re-exported from checkTolerances.ts; round tenons (§5.2): realBodied (isAngled or built tenons), the joint
│   │                     (`tenonJoints`: pairBodies' waiver, `joint` in groundedSet, isHeld's clause (d) with its groundedWithout guard),
│   │                     `stands` (a tenoned part's floor test on its shoulder-trimmed wood), checkedLevelFaces (a leaning part's level
│   │                     faces cut at its shoulders), TENON_HINT (the overlap's mismatch hint);
│   │                     leanFreeChecks.test.ts pins lean-free results byte for byte; dovetails (§5.3, inv 62): realBodied also for a built
│   │                     dovetail, contactRegions' last step dovetailContacts (the wood behind each baseline plus each tail's or pin's
│   │                     INSCRIBED box at its narrowest span; half-blind: one LAP-slab box per built pins dovetail with a lap; lipped: the boxes
│   │                     shifted `L` and offset by the span, the trim on dovetailRun, the slab to the END face, behind regions split around
│   │                     each J rabbet's air; uneven corners: one box per plain margin, the margin's J band × the run × the thickness, a lipped pins
│   │                     Hi's end-most lip left out); designCheck.dovetails.test.ts (overlay fronts pinned there too)
│   │                     (the drawer and the carcass top; the half-blind drawer and carcass); curves (AI-curves §2, inv 38): realBodied also for a
│   │                     part with curves, contactRegions' curve step (each waste's wasteBounds box through `through`, split out by splitRegion),
│   │                     `stands` built for tenons OR curves (B3), checkedLevelFaces skips a `curve`-tagged face (B5); 'curve-fault' ViolationKind;
│   │                     designCheck.curves.test.ts (the Shaker table pinned before curves joined), designCheckPerf.test.ts (the hall table, 40 ms)
│   │                     butt biscuits (inv 70): `biscuited` built when anySlot || anyFaceSlot (partners reads face pairs); one `slot-fault` per face slot and
│   │                     fault kind (faceSlotCheckNote), after the miter slot faults and before the kerf faults
│   ├── plainWood.ts      the plain wood of an uneven corner as the callouts name it (fu 652): by the way it faces in the drawing, the corner's words under BOTH
│   │                     its ends (`trioPlainWood`: `storedCorners`, `fingerCorners`; a box corner only where both callouts print the corner's reading),
│   │                     passed to `partFeatures` by PlanFigure
│   ├── featureKeys.ts    THE feature keys (feature callouts spec §3): partFeatures (identity, owned segment tags, key line; an optional 8th argument `mortiseTenonOf(kind, id)` (fu 714: the trio's `trioMortiseTenons` lookup) keys an unfaulted joined rect tenon or mortise as `mortiseTenonKeyText` with `corner: joint` (one instance per world joint), its tag and true axis unchanged, the joined mortise skipping the slot walk; absent, today's keys exactly; an optional 5th argument `slotJointOf(slotId, family)` (the Plans sheet's `planSlotJoints`, slot joint callouts: a JOINED slot is keyed as its joint, one line per joint; absent, today's keys exactly); an optional 4th argument `relationOf(tenonId)` appends a seated through tenon's `, flush | proud x | x short of the far face` to its tenon key line, supplied by the Plans sheet through `planRelations` — a mortise's
│   │                     (fu 678: hole rows go through `walk`; a row the lookup joins as `dowel` keys `Dowel joint, <n> holes <size>` (`dowelKeyText`),
│   │                     every other row exactly as before)
│   │                     a BISCUIT slot keys the kind `'biscuit'` (`Biscuit slot #<size>`, biscuitText's biscuitSlotKeyText) beside `'slot'`, same place in the list, gated on presence
│   │                     `featureTag(id, 'mortise', m.id)` through mortiseText, judged with the band types (inv 67);
│   │                     a miter slot keys `featureTag(id, 'slot', s.id)` through splineText's miterSlotKeyText (`Spline slot <long> × <kerf>, <depth>
│   │                     deep`, no end words), off the STORED part, trueNormal its miter face's (splined miters §5; the callouts' `Spline` tag deferred);
│   │                     a miter key kerf keys `featureTag(id, 'key', k.id)` through keyText's miterKeyKeyText (`Miter key <kerf>, <depth> deep`; keyed miters §5, KM-R2);
│   │                     a short bench line, no positions; hole sizes through holeSizeText/holePitchText, the bench line's own home (an entering bore's
│   │                     depth from the cut face, entryInWood); the
│   │                     four-corner collapse through curveLineEntries —, fault suffix, true axis/normal), featureTag, FAULT_SUFFIX; b2: every stopped
│   │                     run, swept or straight, one side or two, keys `<name><fillet>, stopped` (Q22); leanNote / leanNotes
│   │                     (the Plans sheet's lean note from WORLD slopes, once per keyed part; inv 47, 57); a compound miter keys
│   │                     `Compound miter <a>° × <b>°` (inv 59), and overruns (exported) reads deepestCorner; joints (joint callouts,
│   │                     jointFeatures, off the STORED part before geometryBoard): one key per stored tenon (round or rectangular, inv 67:
│   │                     rectTenonText, one id scope), stored dovetail and
│   │                     recognised finger set (`<part>:tenon:<id>`, `:dovetail:<id>`, `:box:<dim>-<end>`), no role or position words but an uneven corner's plain wood (`plainWood.ts`, fu 652, the same on both parts); a lipped dovetail's
│   │                     head `Lipped half-blind dovetails, …, <lap> lap, <lip> lip`
│   │                     a FACE biscuit slot keys `'biscuit'` too (`Biscuit slot #<size>`: ONE Plans key row per size across kinds), trueNormal its face normal
│   ├── drawing.ts        drawView: exact hidden-line vector drawing (plus `seams`, a stored glue-up's VISIBLE seam spans, fu 562, present only when any); every segment TAGGED with its feature (`Seg2.feature`); edges from boardEdges (inv 16) plus hole lines from
│   │                     seenIntoHead: a headed hole's inner ring (`into`) seen into its head along the axis is not hidden by its own part (inv 47's one exception, R9)
│   │                     holeDrawingSegments, occluders from worldBodies (the bodies, angle cuts included, holes not), via partGeometry;
│   │                     a curved part's edges come through `curveDrawEdges`, plus `silhouetteLines`; `opts.section` clips lines and occluders to
│   │                     the kept side and returns `caps` (from sectionCaps; absent without a section); a leaning part never
│   │                     takes the box path, its normals turned by the lean, its edges lifted (leanLifts → curveDrawing's
│   │                     ownWoodLift), boardBox from partBounds (inv 47, 57); joint tags (joint callouts §5): a tenon's own edges
│   │                     `tenonHolding`'s tenon (T6a's miter tag wins), its silhouettes `tenonOfViewCurve`'s; a built dovetail's and a
│   │                     finger set's edges by zone (`jointZones`/`zoneTag`: `dovetailTagZone` — `dovetailZone` narrowed to the span for an uneven entry —, `fingerSetZone` (narrowed to a span set's span); each J strip, dovetailJStrips, under
│   │                     dovetailJRabbetSource's tag), after angle cut and band, never an
│   │                     edge on another stock-removing cut's clipped region (a through groove stays the groove's; a set's own `cutIds` excepted)
│   ├── explode.ts        explodeOffsets (hierarchical, floor-lifted; mode 'joints': a jointed part's own term along its joints, jointDirections, fu 257; every named joint and the housings, near-alike pulls counted once, pullOf, fu 1142), EXPLODE_SPREAD/INNER, ExplodeMode
│   ├── housings.ts       fu 1142 (explode every joint spec X5, X6): housings (two parts joined by plain rectangular cuts alone, told from
│   │                     worldSolids; a pair whose boxes meet though its bodies do not, a beveled panel in a groove, from contactSolids, fu 1240: the ways one slides clear of the other), housedDirections (which way out a part takes). Read by
│   │                     explode.ts ONLY; no check, no support. Tests: generate/joints/explodeHoused.test.ts, explodeEveryJoint.test.ts
│   ├── insertCaps.ts     what fills a joint's slot on a section (fu 796, 805, 838; inv 51): jointInserts (part-local halves per flat part id, once per
│   │                     document), insertCaps (cut by the plane, world inches), insertDrawings (Plans: one entry per insert). Never in a part's cap
│   ├── sectionView.ts    section views on the Plans sheet (fu 256): sectionViewOf (flipped = the proper opposite view), markedView,
│   │                     sectionTitle (→ units; from the piece's own min), cuttingLine (null off the piece), hatchPatterns (touching
│   │                     caps differ; boxes first), plugHatches (fu 1100 (j): a plug's hatch, its part's at the other angle; the
│   │                     other spacing where a cap touching the plug uses that)
│   ├── section.ts        THE section cut (inv 51; also exports sliceOutline and sliceGeometryKey for the glue seams, fu 562, never caps): Section, validSection (THE judge of a section: the loader's saved views and
│   │                     the store's setSection, fu 993 (f)), keptBySection (THE side test), sectionPlaneOf, sectionSpan,
│   │                     (fu 572: no change; the exit counterbore sections through holePieces like the entry head)
│   │                     caps subtract a headed bore's stepped profile (head radius within its span, bore past it)
│   │                     sectionCaps (board-local caps minus bores, a per-part local cache; a leaning part's caps clipped in the
│   │                     pivot frame, its bores subtracted board-local first, and returned in leaned WORLD coordinates,
│   │                     buildLeaningPieces, inv 51; a tilted bore the plane meets skips fu 348's rings fast outline; a miter slot's prism subtracted (slotPlanes; the cache keys on capGeometryKey = geometryKey + miterSlotSignature, slotted parts only, inv 68); a miter key kerf's likewise (keyPlanes; + miterKeySignature, inv 69); a mortise's prism subtracted
│   │                     the same way, local and leaning, inv 67), unionOutline
│   │                     (moved to outline.ts and re-exported)
│   │                     Face biscuit slots (inv 70): capGeometryKey appends biscuitSlotSignature; the bound list and the leaning path subtract faceSlotVoid
│   │                     A plug in a wood not the part's own (fu 1100 (a)): SectionCap.plugs, by wood (plugPrisms → plugParts over the final pieces, insidePrism → plugCap); absent when none; plugLines: every plug's glue line (own wood too), drawn only, never in outline; drawing.ts projects it as CapDrawing.plugLines, PlanFigure's SectionBlock draws it (.plans-plug-line, fu 1100 (h)); plugPieces: every plug's part of the cap (own wood too, with plugLines), projected as CapDrawing.plugPolys, hatched by SectionBlock over paper (.plans-plug-ground, .plans-plug; fu 1100 (j))
│   ├── dimensions.ts     overall + chain dimension values and strings per axis (fitting is panels/planDims.ts)
│   ├── plans.ts          planAssemblies: what the sheet draws (copies, mirrored parity); `keyed` / pieceKeyed: which trio keys a part
│   ├── hardwareTree.test.ts  (hardware through the tree: copy, Ungroup merge, Make Unique, repairTree, joinery split)
│   └── treeFixtures.ts, turnFixtures.ts   TEST-ONLY (assemblyDoc; chiralPart, inv 44; chiralCurved);
│                         curveFixtures.ts (TEST-ONLY ARCH, CORNER, CARRIED_ARCH — ARCH's waste with its closing line split, so no preset reads it
│                         and Refine carries it: never import a test module, it re-registers its suite);
│                         hallTableFixture.ts (TEST-ONLY AI curves: hallTable — four legs, four aprons, the front and left arched, a top with
│                         four r 2 corners; the checks' perf guard);
│                         sweepFixtures.ts (TEST-ONLY b1: apronArch, topCorners, notchEdge, frontOnly, plainLoop; b2: twoSide,
│                         stopOnCorner, stopOnArch, stopOnNotch, bowFront, frontAndEnds, twoSideSharp, chiralTwoSide, zoneStop,
│                         wrapThree, wrapFour, the station runs stationRightToBack/FrontToBack/FrontToRight, shortEnds, cornerGap,
│                         cornerGapAs, overlapKinds/overlapCases; chiralAll, all six feature kinds with a hand, for mirrored links;
│                         loader-free);
│                         meshCases.ts (TEST-ONLY c2: sweptIdentity's swept fixtures, moved verbatim, shared by the mesh and edge tests);
│                         shakerTableFixture.ts (the generated, joined, refined Shaker table);
│                         stoolFixture.ts (TEST-ONLY splayed legs: stoolLegs — four levelled legs, rake 8°, splay 12°, linked
│                         in two Shapes —, stoolSeat, stoolDocument, stoolWithCut; square-set legs, inv 59: squareStoolLegs /
│                         squareStoolDocument — the same stool square-set, compound ends, legs 17.125 in — and clearedSquareStoolDocument,
│                         after Clear lean, the compound cuts kept); rakedStoolDocument(rakeDeg) (the square-set stool at another rake,
│                         fu 682: rake 0 leaves the side aprons square-ended);
│                         holesSquareCases.ts (TEST-ONLY angled holes: SQUARE_CASES, the square rows whose geometry
│                         holesSquare.snapshot.json holds — captured from the code BEFORE the tilt, so square holes stay byte for byte)
│                         camClearRims.snapshot.json (TEST-ONLY: the rims of clear cam pairs captured BEFORE fu 599, so a clear pair stays byte for byte);
│                         camBoltFixtures.ts (TEST-ONLY cam-and-bolt: CAM, BOLT — a 15 mm cam and an 8 mm bolt, two stations —
│                         and camPart, a 30 × 11.25 × 0.75 part carrying both);
│                         camJointFixtures.ts (TEST-ONLY cam-and-bolt joint: carcass(units?) → { doc, left, right, shelf } — a
│                         shelf between two sides);
├── store/
│   ├── store.ts          state, edit(), undo/redo/restore, selectionPatch, held points, fu 265: `setProjectPrice(material, price | null)` (one edit; refuses a material the project cannot price or a bad price, returning the words; unchanged is a no-op), fu 1126: `moveNotice` (the Move tool's refused commit, shown by ViewportControls) read ONLY through `shownMoveNotice` (its document and selection), cleared by a grab, `setTool` and `restore`; `placedMoves` (`legSockets.ts`) feeds `movesRefusal` in `translateBoards` and `applyDeltas`; `stretchItems` runs `followLegs` in the stretch's edit since the fu 1126 residue (tests: store.stretchLegs.test.ts, a stretched seat's sockets and a leg moved past the line followed; store.linkedMoves.test.ts; store.linkedMovesMatrix.test.ts, the decider against the unguarded follow, `movesRefusal` mocked off by a `bypass` flag); setDrawbore (fu 711: the closure of joints sharing Fu 1099 (b): `updateTenon` keeps every PRESENT optional key (a stretcher's `depth`, once stripped by a diameter edit; the wedge group, its wood and fat end only beside it).
│   │                     a tenon's or mortise's storage, ONE edit, an added pin fault on any member refuses; D11: the mortise offsets as given or
│   │                     back-projected, the tenon offsets computed, a closure that cannot line up refused; the decision is `document/drawborePlan.ts` `drawborePlan`; `storageMates`), the leg follow (fu 436 + 448: followLegs over the
│   │                     button planners levelDoc and socketDoc, called by setLean and updateBoards' section edits; inv 57; fu 1119: an edited seat re-bores every socket it had, updateBoards' length edits included, and re-pins through followSocketPins; fu 1117: its typed turn or move and translateBoards outside a gesture too, the pin's world side kept by roundPinPlan's turnedSide, legSockets' followPlan judging re-bores together; fu 1120 (b): turnAssembly, mirrorAssembly, mirrorLinkedPart (seats only, `seatsOnly`; the last refused unless every copy of its Shape agrees) and applyDeltas follow too, every caller through `worldIdsUnder` (an instance path stands for its world parts), the gate reading a reflection (`sideAt`) and following a seat only placed anew only when a row left its leg or a fitted tenon its top, a refused group's pins left alone; fu 1120 (c) residue: those two assembly paths carry LEGS too, in the moved set, unless `legJointsKept`; an unpinned carried joint's row side set by `lineSides`; whole or nothing, `lineJointsHeld`, else the follow runs again without legs), `MATE_KEYS`/`mateOnly` (a shape-mate's patch: posture and the three sizes only, fu 672, inv 45), `ownPatch` (updateBoards' LATER
│   │                     target of a Shape: own keys plus the mate's, fu 1002), setKerf (refuses a kerf outside [0, 1):
│   │                     headRefusal (the head's legality and added-fault sentences, one each, before any mutation), the Head select's edits, the two screw presets
│   │                     the loader DEFAULTS one there, so storing it would be silently replaced, fu 98), setGlueWidth / setGlueLength (fu 557:
│   │                     the same rule, outside [0, 1) / [0, 12), `GLUE_WIDTH_LIMIT` / `GLUE_LENGTH_LIMIT`),
│   │                     hiddenIds, copyInRow, group/link/unique actions (invs 4, 24, 34, 42–46); mirrorLinkedPart (the
│   │                     Mirrored checkbox: flag + turn inverseTurn(2a + r), world X, inv 46); linkBoards' part-level flags;
│   │                     setLean (one write per Shape; keepSign / rakeSign / splaySign; `square` — the Set, a first lean square-set,
│   │                     inv 59 —; refusals LEAN_NOT_UPRIGHT, LEAN_PAST_BOUND, LEAN_TURNS_HOLES — the seam re-choice on a holed part,
│   │                     a TURNED lean only —, LEAN_SET_TURNS_HOLES — a Set change on a holed part when leanTwist ≠ 0) and levelEnds (inv 57; writes
│   │                     the plan's holes with length and angle cuts; several ids, fu 445 (1): `levelMany` levels each leaning part in turn on the
│   │                     document the last one left, storage mates skipped, all or nothing, ONE undo entry, a refusal named by `levelManyRefusal`); HOLE_TILT_PAST_BOUND from addHoleRows/updateHoleRow; patchBoard's pivot-keeping
│   │                     resize; moveGroupTo rounds the delta when a part leans; round tenons (inv 58): addTenon / updateTenon /
│   │                     removeTenon (world part, through mapWorld; refused with tenonFaultText or a T8b sentence before edit(); the
│   │                     length never changed; store.roundTenons.test.ts) and boreLegSockets' `tenonLegs` (the seat's rows and every
│   │                     leg patch in ONE edit); stretchers (inv 60): addStretcher (stretcherPlan, then ONE edit: insertItems into
│   │                     the legs' container and mapWorld, a reused leg's list not written; the rung selected) and fitStretcher
│   │                     (STRETCHER_NOT_A_STRETCHER first, refitPlan, ONE mapWorld edit; the no-change check names `length`,
│   │                     `position`, `tenons` and throws on any other key, so a fitted rung pushes no entry); store.stretchers.test.ts;
│   │                     aprons (inv 66): addApron (apronPlan, holesZoneRefusal, then ONE edit: insertItems into the legs' container and mapWorld,
│   │                     a reused leg's list not written; the apron selected; judgeHeld) and fitApron (null for a non-apron, apronRefitPlan, holesZoneRefusal,
│   │                     ONE mapWorld edit; an unchanged part stays the same object, so a fitted apron pushes no entry; `{ shortened }` when fu 719's search shortened tenons, the panel's note); store.aprons.test.ts;
│   │                     copyBoard re-mints tenon ids; cam-and-bolt joint (inv 50): addCamJoint (camJointPlan re-run at click time, in a
│   │                     try/catch for the caller-bug throws, R14; holesZoneRefusal on each write; ONE mapWorld edit; null when exploded,
│   │                     gesturing, a stale id or a planner bug; store.camJoint.test.ts); box joints (inv 61): boxJointCorners (guards, boxJointPlan, ONE edit(applyBoxJoints), judgeHeld on the written document; store.boxJoints.test.ts);
│   │                     loose tenons (inv 71): looseTenonButts(ids, f) (biscuitButts' gates and return over looseTenonPlan; every joint skipped: its note,
│   │                     no edit(), no undo entry; else ONE edit(applyLooseTenons), then judgeHeld); updateMortise refuses an edit of a mortise half of a
│   │                     loose pair on ANY part sharing its storage (looseLockedMortises → LOOSE_MORTISE_LOCKED, before any mutation, LT-R11); store.looseTenons.test.ts;
│   │                     butt biscuits (inv 70): biscuitButts(ids, f) (biscuitMiters' gates; a plan that biscuits nothing returns its note without edit();
│   │                     else ONE edit writes the slots and the created types, then judgeHeld), removeBiscuitSlot (one undo entry; the last removed drops the
│   │                     key); slotRefusal also refuses an ADDED face slot fault (addedBiscuitSlotFaults, gated on hasBiscuitSlots(after), after the miter
│   │                     slots, before the kerfs) with the face words; Duplicate / Copy in a row re-mint face slot ids; a shape-mate's patch strips biscuitSlots;
│                     dovetails (inv 62): dovetailCorners (as boxJointCorners: dovetailPlan, ONE
│                     edit(applyDovetails), judgeHeld; `joint = 'keep'`, `lap = null` positional after swap, half-blind; then `lip = null`,
│                     `lipEdges = 'ends-top'`, lipped fronts), removeDovetail (that end only, through mapWorld; the last leaves no key), copyBoard
│                     re-mints dovetail ids; spec §3.6's refusals before edit(): addTenon / setLean (a lean) on a dovetailed part (dovetailRemoveFirst),
│                     on a box-jointed one boxRemoveFirst (joints on featured parts); addAngleCuts / addCurves / addProfiles / setBands and
│                     updateAngleCut / updateCurve / updateProfile through jointClearRefusal (THE store helper for the four kinds, joints on
│                     featured parts: it words jointOverlap.ts' addedJointHit — notClear ZONE BY ZONE over jointZones, keyed kind|id|zone, an
│                     edit refused only for an ADDED key; dovetailMoveClear or boxMoveClear; featuredJoints.store.test.ts), addCut / updateCut (cutZoneRefusal over
│                     dovetailCutRefusal, or boxJoints.ts' fingerCutInZone on a box-jointed part: a set's own cutIds and cutRunsThrough exempt;
│                     boxJointProtection.test.ts), addHoleRows / updateHoleRow / addStretcher / boreLegSockets (holesZoneRefusal, holeTouchesBox;
│                     a tenon fitted to a dovetailed leg refused too; finger zones too, boxMoveClear) — addCut, updateCut, addAngleCuts, addCurves, addProfiles and setBands
│                     (and since joints on featured parts updateAngleCut, updateCurve and updateProfile)
│                     now return `string | null` (Spec difference 2; callers that ignore it compile unchanged); store.dovetailCorners.test.ts,
│                     store.dovetails.test.ts; store.legFollow.test.ts (the leg follow, fu 436 + 448); store.seatFollow.test.ts (the seat follow, fu 1119); store.seatTurns.test.ts (a seat's turn or move, fu 1117); store.staleTurnPins.test.ts (re-boring a stale-turned seat, fu 1120 (a)); store.deadSockets.test.ts (the press note's count of sockets no leg stands in, fu 1121); store.seatPaths.test.ts (the paths that skipped the follow: an assembly's turn or mirror, a grouped seat's Move, Align and spacing; a seat's own mirror refused in both measured layouts, fu 1120 (b)); store.mateFeatures.test.ts (a mate's patch, fu 672); stretch (inv 64): stretchItems(axis, size, line) (refused at entry exploded, gesturing or
│                     nothing selected; stretchPlan, then ONE edit, judgeHeld, the guide cleared; store.stretch.test.ts) and stretchGuide /
│                     setStretchGuide (view state, ONE writer; cleared by a stretch, by selectionPatch when the selection CHANGES —
│                     an undo or redo included, Ruling 5 —, by setExplode above 0 and by replaceDocument); selectable guides (fu 591,
│                     invs 42, 43, 47): selectedGuideIds / hiddenGuideIds (view state), guideSelectionPatch (with selectionPatch the
│                     ONE selection writer: parts OR guides; openAssembly clears guides too, fu 596), selectGuide / selectGuides, removeGuides (ONE undo entry, refused
│                     exploded, dropHeldOwnedBy per id), hideSelectedGuides / hideOtherGuides / setGuideHidden through applyHidden
│                     (both hidden sets); store.guideSelection.test.ts, store.guideHiding.test.ts
│   │                     (source's Shape users keep theirs, others take the source's); store.mirrorLinks.test.ts
│   │                     addHoleRows/updateHoleRow/removeHoleRow (one edit, held points re-judged after);
│   │                     FAR-SIDE COUNTERBORE (fu 572): `headRefusal(r, cur?)` (cur = the STORED row) with the EXIT_* sentences (verbatim; a blind or headless edit on an exit row
│   │                     is REFUSED, never clears the exit); `storedHead` carries the three exit keys with the head's (all present or all removed);
│   │                     the loader's side is `document.ts` `validateHoleRows`' head-key loop, which copies the three exit keys with the head's;
│   │                     addCurves/updateCurve/removeCurve, the same shape
│   ├── assemblyPick.ts   clickTarget (inv 46)
│   ├── selectionGesture.ts  selectByClick, clearOnMiss (shared by viewport and parts list)
│   └── visibility.ts     visibleBoards, the ONE part visibility filter, and visibleGuides, the ONE guide filter every guide
│                         drawing/snapping reader uses (inv 43; fu 591)
├── storage/          index.ts (THE import site: the chosen adapter, fu 8), types.ts (StorageAdapter: `autoSave` resolves its own verdict; `watchProject` for another tab's writes; `activeProjectId` and `exportRawProject`, the error screen's, R7; `createProject` writes nothing past a size limit), browser.ts, libraryIndex.ts (invs 7, 29–31); get/setShopSettings
│                     (`sloyd.shop.v1`: reading never writes, so a newer build's value survives a rollback; a write
│                     folds `extra` into `materials`); get/setMaterialLibrary (`sloyd.materials.v1`, layout 1; an
│                     get/setHardwareLibrary (fu 405, `sloyd.hardware.v1`, layout 1, the same read-never-writes / `readFailed` rule as the material library; entries pass `validateHardwareLibrary`, imported from `document/`);
│                     get/setBandLibrary (fu 399, `sloyd.bandTypes.v1`, layout 1, the same rule; entries pass `validateBandLibrary` (`document/`: `validateBandTypes`' field rules through one `bandFields`, but the built-in `band-iron-on` is dropped, a solid's wood must be a built-in solid or an `m-s-` id or the ENTRY drops, never pine, and an unknown kind drops rather than refuses); `watchSettings` reports it as `'bands'`);
│                     unusable or newer value reads empty with `readFailed`, and the dialog never saves over it);
│                     get/setJointHardware (fu 1032, `sloyd.jointHardware.v1`, layout 1: the browser's remembered price, pack size and (biscuit, cam) weight per joint-hardware marker; the same read-never-writes rule; entries pass `validateJointHardware`, imported from `document/`); `watchSettings(onChange)` (fu 1033: another tab's write to the materials, hardware, shop or joint-hardware store, as a `SettingsStore`; returns the unsubscribe) beside `watchProject`;
│                     get/setSmallBiscuits (fu 860, `sloyd.joiner.v1`, layout 1: the face-frame biscuit sizes the shop can cut; an unusable value reads none);
│                     get/setLabelStock (fu 529, `sloyd.labels.v1`, layout 1: the Labels sheet's chosen stock id, per browser;
│                     neither throws, an unusable value reads null, only the user's choice writes);
│                     exportProject/exportImage share ONE anchor download helper
├── llm/              types.ts (LlmClient, opaque LlmMessage, inv 37; LlmUsage `elsewhere` for tokens a fallback billed on another model, R16), anthropic.ts (the ONE price table, `usageOf` over `usage.iterations`, `isOfferedModel`, App's one model gate)
├── generate/         prompt.ts (limitLines; SYSTEM_PROMPT teaches the wire `angles` item and the `profiles` array, AI-profiles, and the `arch`/`bow`/`corner` curves, AI-curves), concepts.ts (batch planning), estimate.ts (cost ranges: measured
│                     chars/token, cached prefix, every repair round high; fu 236), refine.ts (refineMessage — names the project's band types
│                     (`Edging types in this design`), KEEP_LINE names curves, edging and edge profiles, the design sent through toWireDesign —, detailFor), run.ts (runRepairLoop, evaluateDesign — THE design evaluation
│                     shared by Generate and Refine, hole, band, profile and curve design faults included — the carried set, carriedInResult per attempt (the kept parts' from carriedAmong, `EvaluateOpts.keptCarried`) —, runRefine — the result's own band types, plain and joined —, runJoinery; dovetails, inv 62: `RefineOutcome.leaning.why` (each kept name's reasons, `keptWhy`; copy review 2026-10-27, replacing the `boxJoints`/`dovetails` flags), the (c) sentence by kind (joinChangedText), `guardedKept` through cornerJointed),
│                     joints/{pocket,sites,recipes,choose,unjoin,repair,tapers,featureZones,alreadyJoined,looseBuild,fingerClaim}.ts (sites.ts
│                     imports THIN_PANEL from document/geometry.ts and re-exports it, so unjoin.ts is untouched) (fu 460, inv 41, 58:
│                     tapers.ts' tenonRefusal and TENON_TEXT DELETED, also from repair.ts' chain and refine.ts' plainForRefine — the chain is
│                     lean, compound, tapers/angles; recipes.ts' `jointed`, featureZones.ts' pre-call `leftAlone` and early gate add hasTenons
│                     (`leftAloneReason`'s round-tenon sentence, before the slot one: document/tenonText.ts `roundTenonedLeftAlone`);
│                     featureZones.ts' boreHit judges each round tenon's `tenonZone` after slots (word `round tenons`, the slot cache's
│                     `slotRegions`); unjoin.ts' `sameJoined` adds `tenons`; fingerClaim.ts' `featuresKey` adds `tenons` and run.ts'
│                     `guardedKept` adds every round-tenoned kept root part; tests joints/roundTenonJoineryFixtures.ts (TEST-ONLY: pegRail,
│                     enteringShelves, stretcheredPosts, postWithOuterBatten, joinedStretcheredPosts), joints/joineryRoundTenons.test.ts, roundTenonsRefine.test.ts)
│                     (fu 970, inv 41, 61, 68–70:
│                     tapers.ts' splineRefusal, keyRefusal and faceSlotRefusal DELETED, also from repair.ts' chain and refine.ts' plainForRefine —
│                     the chain was lean, round tenon, compound, tapers/angles; recipes.ts' `jointed` and featureZones.ts' pre-call `leftAlone` add
│                     hasMiterSlots, hasMiterKeys, hasBiscuitSlots (`leftAloneReason`'s fourth sentence, document/slotJointText.ts
│                     `slotJointedLeftAlone`), and the pre-call and early gate add `cornerJointed` (a box-jointed or dovetailed ENTERING part's
│                     grow and move kinds ruled out before the call, residue (a)); featureZones.ts' boreHit judges a receiver's miter slots
│                     (`slotPrism`, a biscuit slot's JUDGED `biscuitLens`), key kerfs (`keyPrism`) and face slots (judged lens) after holes and
│                     mortises, a null reader → the whole stock box, words `spline slots` / `biscuit slots` / `key kerfs`; alreadyJoined.ts'
│                     `narrowSites` gains `biscuited` (a site across a recognised FACE biscuit pair fixed butt, ruledOutText.ts
│                     `alreadyBiscuitedLine`, recogniser called only when some part hasBiscuitSlots; loose first); run.ts and App.tsx keep
│                     `[...loose, ...biscuited]` out of the call and the price (joineryEstimateUsd's `joinedAlready`); unjoin.ts' `sameJoined`
│                     adds `sameStoredFeatures` (mortises, rectTenons, miterSlots, miterKeys, biscuitSlots within GATE_TOLERANCE, ids
│                     ignored) and compares angle cuts within GATE_TOLERANCE too (module-private `sameAngleCuts`, fu 413); fingerClaim.ts `changedKept` (below); tests slotJoineryFixtures, featureZones.slots, featureZones.cornerJointed,
│                     recipes.slots, alreadyBiscuited, slotsUnrefused, unjoin.features, changedKept, the slot families in unjoin.property;
│                     featureZonesPerf: fu 978 (m), featureAllowed runs no trial when corner joints are the only features, the trials
│                     never reading them, equality and a MINIMUM-of-9 guard);
│                     rect tenons and mortises, fu 905 round 1, inv 41, 67, 71: no refusal (rectJointRefusal / RECT_JOINT_TEXT deleted) — recipes.ts'
│                     LOCAL `jointed` = cornerJointed || hasRectTenons || hasMortises leaves such a part's size and place alone (`leftAloneReason`'s third
│                     sentence, rectTenonText.ts `rectJointedLeftAlone`; cornerJointed unchanged); featureZones.ts rules out BEFORE any trial every
│                     `GROWS_OR_MOVES_E` kind (a `satisfies Record<TrialKind, boolean>` table) at a site whose ENTERING part has one (the `RuledOut`
│                     entry marked `leftAlone`, its line run.ts' `leftAloneReason`, fu 972), and its boreHit mortise rule (pockets and trim slabs meeting a mortise) is now reached;
│                     alreadyJoined.ts `narrowSites(doc, flat, found)` → `{ sites, ruledOut, loose, usesLoose, biscuited }` (`biscuited`, fu 970, above): featureAllowed, then ONE looseTenonJoints call (only when some part hasMortises)
│                     fixing a site already joined by a recognised loose pair across that contact as butt (`loose`, its note
│                     ruledOutText.ts `alreadyLooseLine`; `usesLoose` = that call found a pair), then `looseTrial` (fu 905 r2 D1: the
│                     loose-tenon kind withheld, no line, at a definition copy (splines.ts `definitionCopy`) or a site without ONE contact
│                     (`contactOf`), else kept only where ONE `looseTenonPlan(doc, ids, LOOSE_AUTO, { only })` joins it; a string or an
│                     unaccounted plan → each site alone, then the survivors together once), THE narrowing of runJoinery, joineryShape and
│                     App's dialog; it also exports `LOOSE_AUTO` (every planner field Auto) and `chosenContact` (the build's `only` match,
│                     `contactOf` + `samePair`); run.ts `sent` (not leftButt and not loose: a loose site the finder offered only butt is
│                     neither sent nor priced; joineryEstimateUsd's optional `joinedAlready` (was `loose`), `usesLoose`); `leftButt` ignores the raw site's
│                     `loose-tenon` (allowedFor offers it at every end-into-face site, no threshold; the trial decides); choose.ts:
│                     `loose-tenon` in JOINTS before butt, its prompt line and rule of thumb, `siteMessage(doc, sites, usesLoose)` (the
│                     `The design already uses loose tenons.` line), `jointsRepairMessage(v, skippedLoose)` (one `Site N: the loose tenon
│                     could not be made (…)` line per build skip; none → byte for byte as before); featureZones.ts: loose-tenon is NOT a
│                     TrialKind (the box-trial loop skips it); recipes.ts applyJoints builds nothing for it (butt, no `applied` entry);
│                     cornerKinds.ts (fu 488, fu 501): `CornerKind` (`joint`, `words`, `plan` → corners, notes, `apply`) and its two
│                     values, `BOX` (boxJointPlan + applyBoxJoints with `boxAuto`: the thinnest part's `defaultFingerWidth`, `swap: false`)
│                     and `DOVETAIL` (dovetailPlan + applyDovetails with `DOVETAIL_AUTO`: through, `DEFAULT_DOVETAIL_SLOPE`, Auto count,
│                     `swap: false`) and `HALF_BLIND` (the same with `joint: 'half-blind'`, lap Auto; `lap: true`: its trial sets
│                     `Site.lapIn`, the plan corner's pin part, which choose.ts' siteMessage prints as `(lap in <part>)`). cornerBuild.ts `buildCorners(kind, tree, flat, sites, choices)` (fu 488 D3, fu 501 D3, inv 41, 61,
│                     62; was boxBuild.ts `buildBoxes`): run.ts calls it for BOX after applyJoints' write-back, then for DOVETAIL, then for HALF_BLIND,
│                     each on the last result, before the loose build; the sites chosen `kind.joint` jointed through its planner: planned TOGETHER when the plan's corners are EXACTLY the chosen
│                     pairs (the planner has no `only`), else per site in site order on the running doc; the plans' notes, then
│                     `<enter> → <receive>: left as a butt — <reason>.` per refusal (`skippedBox`, `skippedDovetail`: repair feedback, never a violation).
│                     alreadyJoined.ts `cornerTrial(kind, …)` (fu 488 D2, fu 501 D2; was `boxTrial`; last in `narrowSites`, BOX, DOVETAIL, then HALF_BLIND): ADDS `kind.joint` before `butt` at an end-into-face
│                     site whose pair the planner joints: the candidates TOGETHER (a corner of the plan), alone on a refusal; never at a
│                     `jointed` part (recipes.ts, the left-alone predicate) or a definition copy; no ruled-out entry. `kind.plan` is the trial's and the build's ONE call.
│                     looseBuild.ts `buildLoose(tree, flat, sites, choices)` (fu 905 r2 D4, inv 41, 71): after the box write-back, the
│                     chosen sites planned TOGETHER through looseTenonPlan + applyLooseTenons (links as they stand), `strays` (a part no
│                     chosen site names; a NEW mortise whose mouth lies on an unchosen contact's face; `extra`) escalated by `planSet` /
│                     `unlinkSet` (treeEdit.ts `unlinkParts`: the evidence's Shape users, then every chosen one; an uncured stray is the
│                     `LINKED_STRAY` refusal, a throw only with no Shape user written), a whole-action refusal → per site in site order on
│                     the running doc; notes `<enter> → <receive>: left as a butt — <reason>.`; `NO_SINGLE_CONTACT` (unreachable today);
│                     `UNACCOUNTED` (a plan that neither joins nor skips a chosen contact is a refusal, never a throw); ONE
│                     `looseUnlinked` note when an unlink landed;
│                     ASSERTED by looseTenonJoints; no loose choice → `tree` itself, no planner call; run.ts `build` runs it after
│                     applyJoints + writeBackFlat, checkDesign reads its doc when it changed, `applied` gains `loose-tenon` / `butt`
│                     entries, `skippedLoose` is feedback, never a violation; tests chooseLoose, looseOffered, looseBuild, runJoinery; unjoin.ts readJoints' `resizeAt` re-anchors mortises and face biscuit slots (rebaseMortises, rebaseBiscuitSlots),
│                     resizeEnd's exact inverse; tests mortisedLeftAlone, alreadyJoined, mortisedReadBack, tapers (joinery runs around them),
│                     rectTenonsRefine.test.ts (a real joined Refine keeps them)) (fingerClaim.ts: claimFingerSets / restoreFingerSets, the finger sets taken off before readJoints and put back after, and `claimThenDecide`, the ONE claim-then-decide step (`joined` judged on the CLAIMED flat) shared by Refine's gate and Repair, inv 61; recipes.ts skips or refuses a site that would resize, trim or move a box-jointed or dovetailed part (`cornerJointed`; `leftAlone` words it by kind), and — dovetails, inv 62, and box joints since fu 662, inv 61 — a pocket, rabbet or half-lap notch reaching a dovetailed end's zone or a finger set's (`intoCornerJoints`, was `intoDovetails`: a PROBE pocket judged by the store's `dovetailCutRefusal`, then `fingerCutInZone`, a through groove exempt; the tenon, dado and lap boxes read BEFORE the grow, `tenonBoxes` / `dadoBoxes` / `lapNotches`); fingerClaim.ts' `changedKept(original, refinedPlain, joined, names, drop)` (the (c) guard, was `changedBoxJointed`; its keys compare by value through `stableJson`, field order ignored, list order kept, fu 493; fu 970 D6, inv 61 (c)): a box-jointed or dovetailed kept part judged as before (finger sets, dovetails, size, cuts as a multiset), any other kept part by size, stored features and holes exactly (`featuresKey`, stored order on purpose) and the REFINED PLAIN part's cuts as a sub-multiset (`cutsWithin`: joinery pockets may be re-cut); run.ts passes `refined`; both read its Y less the re-ground's uniform drop (`JoinResult.drop`, signed, the exact drop applied to every part; fu 494); repair.ts' `changedDovetailed` refuses a repair that would change a dovetailed part; pocket.ts: `pocketFor` stores its own numbers on the grid, `onGrid`, because a box arrives through world differences and reflections and the cut list compares stored cuts exactly (an optional `id` for a probe that mints none); featureZones.ts: `featureAllowed` + `RuledOut`, per-site ruling-out of joint kinds by watched trials (inv 41; rabbet and half-lap units; a stopped dado per stop end, `endHits`, narrowing `stopEnds` to the ends that clear — "Offer clear ends", chunk 3; bands judged in the original frame, P9–P11, word `edge band`); recipes' `JoinWatch` (observer of cuts and resizes during a trial) and `rebaseHoles` (from `document/holeRebase.ts`) / `rebaseCurves` / `rebaseProfiles` (re-anchored on resize, undone by `resizeAt`; `sameCurves` / `sameProfiles` in the gate; featureZones judges curves and profiles in the original frame, P5, and exempts a curve or straight profile that only meets a growing end when its waste on an `END_FACE` (1e-6) slab stays out of the tenon section, `meetsOnly`, fu 415; `rebaseCurves` re-stores an arc at the half-circle bound at its new chord's bound, C1; tests: holesOracle / curvesOracle / bandsOracle (the backstops), holesRebase / curvesRebase, featureZones(.curves, .bands), joinWatch); sites.ts `rangesOf`' inset clearance (`bandClearance`, chunk 3 F2: a stop end beside a receiver band raises the smallest inset to clear its strip); `document/ruledOutText.ts` (`FeatureWord`, `profileWord` (`<kind> profile`), `ruledOutLine`: the run-summary notes, one line per ruled-out site, shown in the run's outcome notes; spec §3.5; the word `tenons`, verb `are`, and `alreadyLooseLine`, fu 905; the words `spline slots`, `biscuit slots`, `key kerfs` in `PLURAL`, and `alreadyBiscuitedLine`, fu 970); holes.ts `holeRegion`; tapers.ts: taperConflicts, angleConflicts + clearsTenon, jointFaults (model-facing `angle-joint`, for evaluateDesign), joineryRefusal(entry, …) — the ONE joinery refusal decider, `leaningRefusal` first (JoineryEntry 'joinery' | 'repair' | 'refine', one sentence each; Repair and a joined Refine call it directly, inv 41, 57), then `tenonRefusal` (round tenons §9: a part with any stored tenon, one sentence each; Repair and a joined Refine call it too, after the lean), then `compoundRefusal` (square-set legs §4, inv 59: a part with a compound end cut, `hasCompoundCut`, one sentence each; Repair and a joined Refine call it too, after the tenon); inv 41; recipes' `refaceFromEnd` re-stores an end cut from another face, fu 205, and `rebaseAngleCuts` keeps angle cuts on their wood, fu 307); unjoin + gateUnjoin
│                     read joints back, proved by an exact (1e-9in) re-join (readJoints = the lenient
│                     body; R6: `trimmedBack` reads a grow joint into a receiver a panel trimmed, and a grow reading that
│                     clashes with the panel's own rabbet unit is read again as a rabbet; fu 493: ONLY when the strict reading does not prove,
│                     `gateUnjoin` reads again letting a dado's groove run out to the receiver's face along its length axis
│                     (`runOutEnds`, recorded as `JointChoice.runOut`, re-cut by recipes.ts' `runOutGroove`; never from the
│                     model or `defaultChoice`; fu 986: a stopped dado's too, the groove less its notch's strip, never at its stop end);
│                     unjoin.property.test.ts is the
│                     property: any Add joinery output over a valid choice set reads back, 18 fixture families, a mortised receiver (fu 905) and four slotted, keyed or face-biscuited families with every recognised spline, key and biscuit joint kept (fu 970)); runJoinery's `fixed` keeps recorded joints passing validChoice (a kept stopped dado's no-longer-flush stop end through choose.ts' `keptStopSite`, fu 986; a kept mortise-tenon, dado or stopped dado whose kind or stop end the feature narrowing dropped through choose.ts' `keptFeatureSite` (the kinds: featureZones.ts' `KEPT_SIZE_KINDS`), kept only when featureZones.ts' `keptClear` clears it at its OWN size and it is not skipped, fu 421; the ruled-out summary is built after the loop and skips re-admitted sites), `alsoPresent`
│                     = original's problems; repair.ts = fu 240's prune-and-prove (a stray must be empty
│                     and its twin the same stored part; evidence rule); joints/fixtures/ = damaged docs made by the buggy 4a340f7
├── useGenerations.ts, useJoinery.ts, useRefine.ts, useRepair.ts   write only via createProject(…, {activate:false}) (inv 36); they sit beside App.tsx, not in
│                     generate/, because they own React state and storage writes (moved from CLAUDE.md's layer order, 2026-10-30)
├── viewport/         NO unit tests by design. Viewport (its `splineHalves` memo: `throughSplineHalves(flatDocument(doc))` once per document and only when some part has a through slot, TS-R12; keyed miters' `keyHalves` merged into the same map once per document, only when some part has a kerf (keyed miters spec §5); BoardMesh draws each half in the spline's flat colour, `FrontSide`, TS-R11, and fills a section's cut through one from the `inserts` prop (`insertCaps.ts`, fu 796); its StretchGuide: the stretch line's translucent plane, inv 64 — no raycast, no depth
│                     write, no clipping plane), BoardMesh (inv 21; butt biscuits: `slotSig` appends biscuitSlotSignature and the feature lines
│                     add each face slot's faceSlotLines, clean by biscuitSlotInStock, which X-ray reads too; browser-checked only), MoveTool +
│                     moveCandidates, TapeTool, Gizmo (invs 3, 10, 42; dragTarget rounds a leaning part's DELTA, the handle at partBounds' centre, inv 57; review R2: `gizmoTarget` the pure centre/size of what it moves; every commit is the mouse-down corner READ FROM THE STORE plus the drag's delta, only the moved axes, a still press writes nothing (D5); a capture-phase pointerdown re-syncs the proxy before three-stdlib copies its start (V1) and clears `pressedOnHandle`, which the controls' `onMouseDown` sets; a capture-phase click/dblclick listener on the same element (R3F's connected one) stops a click whose press began on a handle, so a still press never reaches R3F (no miss, no part pick, no assembly open; fu 872 (d), the GuidePicker pattern); every dropped controls instance is disposed, deferred so StrictMode's simulated remount keeps it, and one dropped mid-drag gives orbit back (V3, V4)) + gizmoPatch.ts (the flip fix and size ceiling, tested), GuideMarkers, GuideLines (construction lines), LiveDims + liveDims.ts (fu 258: the selection's overall world size on its box, live; `liveBox` = `partsBounds` over the covered world parts, hidden ones counted; `sideFor` pushes each line to the camera's side, OUTWARD from the piece on an axis the view is square-on to; an edge-on axis is skipped; mounted under `showSizes && tool === 'select' && explode === 0 && !clean`; the pure helper is tested), dimDraw.ts (the ONE home of the dimension drawing contract — `noRaycast`, `LABEL_Z`, `TICK`, `tokenColor` — shared by PlacedDims and LiveDims), DimLine.tsx (review V6: THE dimension line; one `Line2` per mounted line, points rewritten in place by `writeLinePoints` (tested), its material kept for the line's life; never drei's `<Line>`, which recompiled the line shader on every drag step), PlacedDims (inv 65: placed dimensions in the viewport — segment A to A′, dashed leg, ticks, a drei `Html` label, `--dim-placed`; mounted under `explode === 0 && !clean`, no raycast, not a snap source, skips detached and hidden-part dimensions; hover from the list; labels at `zIndexRange` `LABEL_Z = [1, 0]`, never drei's default, which drew them over the Plans sheet and every dialog),
│                     GuidePicker (fu 591: the Select tool's guide click, below), projector.ts (`projectorFor`, `ndcDepth`: the ONE
│                     world→canvas projector of MoveTool, TapeTool and GuidePicker, so their depths share one scale),
│                     dimDrag.ts (pure, TESTED, fu 616: the numbers of dragging a placed length's line off its points: `offsetDirections`, `dragDirection`,
│                     `alongRay`, `heldPoint`, `draggedOffset`; the pointer is `GuidePicker`'s; `store/store.dimPlacing.test.ts` has the rest),
│                     dimLabels.ts (pure, TESTED, fu 622: `placedDimsDrawn`, the ONE derivation of the drawn placed dimensions, read by
│                     PlacedDims and by Save image's capture; `layoutDimLabels` / `paintDimLabels`, the values painted onto the capture as
│                     `.dim-label` draws them, because drei `Html` labels never reach the PNG; `Capture`'s `withDimLabels` composites them),
│                     SnapMarker (`SNAP_COLORS`: the colour floors are TESTED, `snapColors.test.ts`; method `docs/snap-hues/`), snapPick (screen-space nearest, on purpose), grain*.ts,
│                     viewCamera.ts (pure, TESTED: the move to a saved view, `poseBetween` / `samePose` / `VIEW_MOVE_MS`, stepped by CameraKeys and asked for by `ViewportHandle.goToCamera` (`setCamera` jumps), fu 542; `orthoHeight` / `orthoZoomFor`, an ortho zoom stored as a visible HEIGHT so a window resize keeps the extent;
│                     `pendingPoseReady`, the condition a saved-view pose waits on), framing.ts (pure, TESTED: STANDARD_VIEWS = the Plans sheet's views, viewDirection, subsetBounds
│                     with explode offsets, zoom/distance); Viewport's `ViewportHandle` (showView, settled — a pose applied and two frames drawn,
│                     false after 120 frames, fu 541; capture — the clean
│                     frame hides Gizmo/MoveTool/TapeTool by a `hidden` prop, NEVER by unmounting them); grain:
│                     grainLog.ts (the log a board was cut from: rings about the pith), grainFaces.ts (which cut each face
│                     shows, by material kind), grainTexture.ts (the cached greyscale masks tinted by the material's colour,
│                     inv 12; `woodCut` states inv 14); gizmoScale.ts (`gizmoWorldSize`, the gizmo's size cap against its board,
│                     inv 10's floor `GIZMO_MIN_CAP_INCHES`)
│                     (invs 12, 14, 15, 17, 35), pointer.ts, gridDensity, screenScale, extent;
│                     grainTiling.ts' hole path (inv 50): bodyMesh (holed faces; seam faces subtracted only in holed
│                     bodies), faceTriangles (rings as holes, clip-split fallback; ringsClear judges pairs on their discs, and a TILTED ring whose disc meets another on its drawn ring, convexApart, fu 451), holeMesh (one hole's wall + bottom;
│                     clean = unclipped), holesMesh (every hole of a part, ONE geometry); holesPerf.test.ts (the guard, X-ray voids too);
│                     grainTiling.ts' pin windows (fu 1122): holeMesh's crossing branch (a pin's wall to its loops), `windowWall` (a socket's wall: triangulates `socketWindows`' layout, never a second clearance test), `windowedWall` (a mortise cheek in its plane; `steppedWalls`' `merged` L); pinCrossingMesh.test.ts;
│                     grainTiling.ts' cam floor window (fu 599): one planar crossing polygon per side (R9), the cam's floor notched and triangulated through earcut, watertight;
│                     holeVoids.ts (fu 830; `VoidCap.polygon` a planar SIMPLE polygon cap, triangulated in its plane, the cam's notched floor; `VoidPiece.open` open rings, no closing quad where a piece opens into another void, fu 599): holeVoidGeometry, the X-ray ghost of a part's holes (holeVoid's pieces, wound outward, flat
│                     normals, typed arrays sized up front), and drawsVoid, the ONE decision of which holes get one (clean, or an entering
│                     bore or an OPEN notch (fu 1098 (e): its void cut back at its edge, `holeFaults.ts` `notchVoid`) with no `holeFaults` fault; `holeInStock` does not judge meets-hole or meets-mortise, so such a hole gets a void) — BoardMesh's rim split reads it too;
│                     a STEPPED mortise (haunched tenons chunk 2): `steppedWalls` / `notchOf` build the pocket with its step watertight over `mouthRing`, `stepRoles` and `stepPrism` (a run-out step trimmed to the end, `mortiseWatertight.test.ts`);
│                     a tilted bore: elliptical rings on the face planes, ringDisc (its conservative disc for the clearance
│                     tests, fu 451), the far ring at `reach` or the bottom disc square to the bit (holeBottom); watertight
│                     a cam pair (inv 50): the bolt's band to camLoop, no bottom; the cam's window triangulated in its unrolled plane with
│                     the loop (from camLoop(mateHole(cam)), bit-identical) as a hole; the faulted path clips as before (fu 597)
│                     xray.ts (pure, TESTED: fadedFor — THE decision of a part's faded look: outside the open assembly (gated on
│                     `clean`) OR X-ray on and not covered by a non-empty selection (not gated on `clean`); x-ray spec §3)
│                     sectionPlane.ts (THE shared clipping plane, inv 51); BoardMesh draws its part's cap (a leaning part: its group gets the lean as ONE derived transform, the `leaned` memo, and its cap is drawn as a sibling at identity, inv 57); sectionPerf.test.ts
│                     grainTiling's drawsAsBox (THE BoxGeometry-or-bodyMesh routing: a box no hole reaches,
│                     on a part WITHOUT curves), bodyMesh's radial normals on chord faces and curvedPart (seams dropped, welded,
│                     conformed); conform.ts (insertOnEdges, centroidFan, welder, CONFORM_EPS 1e-7); capOutline.ts (CAP_DARKEN, EDGE_DARKEN, capOutlineColor: a cap's outline legible on
│                     a dark cap; fu 347); edgeContrast.ts (SELECTED_EDGE_LIGHT/DARK, relativeLuminance, contrastRatio,
│                     selectedEdgeColor: a selected part's line colour by WCAG contrast, SM-R15; edgeContrast.test.ts); capFill.ts (THE cap fan,
│                     moved out of BoardMesh; conformed for a curved part); curvesPerf.test.ts (the guard; minOf9 repeats a round over its bound, at most 3, fu 1015 (b)),
│                     curvesWatertight.test.ts (every directed edge matched), bodyMeshIdentity.test.ts (holed, uncurved: master's bytes)
│                     mortises (inv 50, 67): grainTiling's mortisedFace (rings and mouths cut as holes, else the convex split), mortisesMesh
│                     (four walls and the bottom, flat explicit normals), mergeHoledPlanes admitting CLEAN mouths (judged exactly), MeshOpts
│                     { twins?, bandTypes? }; BoardMesh's mouth rims; mortiseWatertight.test.ts (every directed edge matched)
│                     bandFaces.ts (edge banding chunk 2): bandLooks, bandViewSignature (BoardMesh's memo key), bandReadSignature (every band, faulted included: the in-stock reading's
│                     memo key for mortises, slots, kerfs and face slots, fu 724, inv 15), bandedMesh (THE band paint:
│                     a post-pass moving on-side triangles into groups 6+, UVs along the stretch); bandFaces.test.ts
│                     halvesSignature.ts (fu 814): halvesSignature, the key of BoardMesh's spline/key/loose half meshes (materials and
│                     part-local vertices, exact; Viewport's halves map is rebuilt per document); halvesSignature.test.ts
│                     halfGeometry.ts (fu 1102): halfGeometry, ONE drawn half's geometry (BoardMesh: spline, key and loose tenon halves),
│                     the hull mapped by pointToLocalXYZ first; a ROUND loose half's `stadium` shades its sides by `stadiumNormal`, caps
│                     flat; without it the plain ConvexGeometry, byte for byte; halfGeometry.test.ts
│                     c2: grainTiling's `partMesh` (a shaped part's ONE geometry, six material groups; no memo on the bodies, A3: they are shared across poses and ids), twinSkip.test.ts
│                     b1: bodyMesh shades a swept profile's faces by `sweptNormals` (sweptNormals.test.ts; per face, so a ~0.005 rad step at a
│                     tangent point); `runoutFor` falls back to `runoutOf` for every view-curve id; b2: a `stop` face takes its cutter from the
│                     stop frames only (`stopRunoutNormals`), any other run-out face from `sweptRunouts` only; a vertex ON a stop plane takes the
│                     band's normal (`stopJunctions`); stopNormals.test.ts
│                     fu 1099 (g), 1101: bodyMesh shades a tapered tenon's cone facets and a ROUND rect tenon's sides by `tenonSurfaceNormal`
│                     (bodies.ts; returns normals part-level for such a part, so `bandedMesh` keeps them), `mortisesMesh` a round-ended
│                     mortise's walls by `stadiumNormal` (hulls.ts), reversed into the air; tenonNormals.test.ts
├── panels/           UnitsSwitch.tsx (the project's in/mm switch: a document edit, undoable, locked while exploded); docBound.ts (`useDocBound`: an action section's message bound to the document it was about, shown only while
│                     that document is current — box joints, dovetails, Cam-and-bolt, the Stretcher and Apron add sections; R14);
│                     DimensionField/NameField (invs 5, 9; optional `label` (aria-label, default `Part name`) and `focusOnMount` (focus and select once on mount) for the Views rows; `className`, `disabled`, `title` for the toolbar's project name, which is a NameField since review R2 (V2, S5): commits once, never owns `gesturing`), Properties (the Mirrored checkbox on a linked part), CopyInRow,
│                     RootErrorBoundary.tsx (R7, D3: wraps App in main.tsx; a render that throws shows the project's stored file, another project, or a blank one, then reloads),
│                     FileMenu.tsx (Export/Import's error surface; `SaveIndicator`; banners: `CapRefusedBanner` (an edit refused past a size limit, the store's `capRefused`, R7), `StorageBanner` (storage does not work), `SaveFailedBanner` (the open project's save failed and is retried, fu 871 D), `ChangedElsewhereBanner` (another tab wrote it, fu 871 E)), saveText.ts (the ONE home of the unsaved-project refusals: switch, import, duplicate; fu 871 A–C),
│                     PartsList (a mirrored part's ⇋ badge, `role="img"` "Mirrored"),
│                     Toolbar, TapeReadout (invs 27, 28), GuidesList, ProjectMenu (its per-file rule below, in full: a row click closes the
│                     menu at once; `onOpen` resolves null or why the project cannot be opened (`storage.readProject`, asked only
│                     on failure so the switch path keeps `loadProject`), and a failure reopens the menu on that row with the
│                     message, focus on the caret, fu 35),
│                     SettingsDialog, GenerateDialog, JoineryDialog, RefineDialog, RepairNotice, CutList, PartDiagram,
│                     SheetLayout (index labels are cut-list ROW numbers via its `numbers` map; a callout's number sits in a row outside the
│                     drawing's nearer long edge — `packRow`, measured boxes, ordered by the part's centre — with a leader from the
│                     part's near edge to its own number), diagramScale, diagramLabels (inv 19); planBalloons
│                     (anchorsFor / layoutBalloons: the exploded view's balloon columns; with none it IS layoutSingle; fu 667: keyAnchorsFor and the key balloons
│                     beside the part balloons, parts keep their room, keys take what is left; one radius measured over numbers and keys; balloonNotes appends
│                     keys after numbers; with no keys byte for byte as before); planKeys (a trio's
│                     feature tags: chooseView, letters, anchors, merge and push; pure — view order true and visible, visible, true
│                     and hidden, any hidden, ties Front, Side, Plan; same-letter tags within a diameter merge, others pushed out
│                     along their leaders and clamped inside the figure, a tag that still overlaps not drawn and its letter noted); Popover (Claude ▾, More ▾; an item may carry a
│                     `title`, and `items` may be a function, called on each render while open; ProjectMenu's own copy keeps the fu 250
│                     guard — a null-`relatedTarget` focusout ignored while a pointer is down inside —, and its caret, Duplicate and arm
│                     buttons focus themselves on click),
│                     Banding (the Banding section, the additions' pattern: while no selected part is banded only `+ Add banding ▾`; once
│                     any is, a select per side, `Band ▾` — each type's all edges / long edges / ends, Remove all bands —, Corners only where
│                     `bandsMeetAtCorner`; both menus end with `New solid edging…` (`onNewBandType`: App opens Materials & prices with
│                     `newBand`, a new Solid row's name focused — read off the KEPT state, StrictMode runs initializers twice); options judged on focus, a refused one greyed with its reason; Mixed
│                     writes nothing untouched; one `setBands`, one undo entry) on bandingRefusal.ts (bandEditRefusal: an ADDED band
│                     fault on any selected part; bandsShownCorner). fu 399: both menus also list the browser band library's OFFERABLE types (`bandOffer.ts` `offerableBandTypes`: not in the project by id or name; a solid's wood a built-in, a custom one the project holds, or one `pickerLibrary` offers from the material library), detail `From your library`, judged over `[...types, entry]`, a pick `setBands(…, adopt)` (type + wood + bands, ONE edit); the per-side selects stay project types only,
│                     ViewportControls (tools/view over the canvas), ActionBar (three actions, More ▾,
│                     trash), GuidesFooter (opens itself when the guide count goes up or a guide becomes selected, fu 591; never closes itself), EyeIcon (the eye shared by PartsList and GuidesList), DimensionsFooter / DimensionsList (placed dimensions spec §5, inv 65: `Dimensions · N`, the GuidesFooter pattern, shown only when N > 0, opens itself when the count rises; one row per dimension `X 23 1/2"  <part> to <part>`, `(part deleted)` / `(hidden)`, an end without a name `a deleted part`, hover sets `hoveredDimension`, ✕ is `removeDimension`; the list sits inside EditLock), ViewsFooter / ViewsList (saved views spec §6: `Views · N`, Save view, Save images from two views (fu 541: App's `saveViewImages` through the capture loop, `<project> — <view>.png`), one row per view with go-to, a `NameField` rename, Update, ×; NOT inside EditLock, inv 47 carve-out; Save view focuses the new row's name once), AlignSection (the multi-selection panel's Align: nine buttons, Space evenly with 3+, the anchor named), StretchSection (inv 64: Overall size in the assembly and multi-selection panels, and headed Stretch after Position in the one-part panel without the axis carrying the part's thickness (fu 545), inside EditLock: three extent fields, typing arms one axis (nothing on blur), Stretch at from the min face with Middle, the stretchPlan preview or its refusal as a field-error, Stretch / Cancel; sets the stretch guide), LabelsSheet (part labels: true-size
│                     sticker pages, Stock, Start at; opened from the cut list in its place), PlansSheet / PlanFigure /
│                     planLayout / planDims (the Plans sheet: figures, one-scale third-angle layout, dimension fitting; placed dimensions, inv 65: `planDims.ts` `packPlaced` packs a view's placed lines into rows by occupied span (`PlacedLabel` centre / past / before, chosen by ROOM), `noRoomNote` and `offDrawingNote` say what is not drawn; when a band overflows, lines from one datum share a running line (`withRunning`, `runningNote`, fu 623); `planLayout.ts` `PLACED_ROWS_MAX` (6 rows per band) and `TrioRows` (`layoutTrio`'s rows and `overGap` / `overRight` / `overTop` reserves), `trioScale(parts, bandTypes, placed?, units?)`; PlanFigure's `fitPlaced` re-packs at each new scale until the row counts hold, on paper that takes in ends off the piece (`paperFor`, `pastEdges`, fu 624);
│                     PlanFigure's Elevation draws placed dimensions first, outermost row first, under `.plan-dim-label`'s halo (R9); PlansSheet's empty sheet names detached dimensions (inv 65).
│                     PlanFigure's `pathOf` chains a segment into the previous subpath only when its start meets the previous
│                     end AND it is the same part, so a hidden rim dashes continuously); PartDiagram draws hole ellipses
│                     (rx = r·sx, ry = r·sy), centre crosses, dashed sides and the hole notes (keyed by row); a tilted bore's
│                     ellipse as a `<path>` of TILT_ELLIPSE_POINTS points in user units and its slanted band (`quad`);
│                     MaterialsDialog (fu 1032: `SavePlan.jointHardware` and `SavePlan.unwritten` (what a failed write left unwritten); `planJointHardware` in hardwareLibraryDraft.ts plans the remembered joint-hardware rows, a marked row judged on its numbers; `FreshStores` is what `readFresh` returns) (fu 1033: Save calls `readFresh` (App: the four storage getters; default: its own props) and plans `planSave`/`planHardwareLibrary` against THAT, refusing before `onSave`; prices are `mergeShop(fresh, saved, changed)` with `changed` judged against the parsed open-time buying (`openBuying`), a new row always changed; rows are never rebuilt while open; `FreshStores`; the `libraryReadFailed`/`hardwareLibraryReadFailed`/`jointHardwareReadFailed` props are LIVE (App re-reads on another tab's write) while the dialog's `open*Failed` snapshots are OPEN-time: Save judges `libraryWritable`, the fresh plans and `unwritten` by the snapshots, with plans against the last readable store values, so an edit whose store went unreadable after it was made is reported, never dropped; a store unreadable at open stays read-only for the dialog's life: its controls, plans and status line follow `open* || live`). MaterialsDialog ("Materials & prices": built-in prices, the board-foot `Rough lumber (4/4, 5/4, 8/4…)` checkbox (aria `<Material>: rough lumber`, fu 271), custom definitions + prices, library rows;
│                     one Save = one project edit + library + prices; refuses, never clamps) on materialsDraft.ts (THE
│                     pure rows/refusals/planSave/rebaseRows) and MaterialDefinition; ProjectPriceField.tsx (fu 265: a Buying entry's
│                     project price, a draft field like AutoField on priceDraft's keptPrice/priceText; inside EditLock; commits
│                     through the store's setProjectPrice, empty = remove; a refusal shown in the field, hidden in print; fu 1136 (a):
│                     also each per-board price, one field per size CutList offers — bought, named unpriced by fu 273's note, or
│                     stored — the per-bd-ft field on a piece-bought entry only while stored); priceDraft.ts (THE price text, parse and keep
│                     rule for all three sections: an untouched field keeps its stored price exactly, R13; every size field keeps its
│                     stored size the same way: `keptDim`, `draftSheet` from `sheetFrom`, `lengthOf`); its Currency (fu 270) is CurrencyPicker.tsx (the offered list, a stored code not on it shown as itself, the relabel note, a malformed stored code's notice; enabled while locked: not the project's), the price labels reading `currencySymbol`; its Rough sizes section (fu 1027) is RoughSizes.tsx on roughSizesDraft.ts (inches, ruling P1; the standard table stored as nothing; changed judged against open; fu 1050: its refusal and a damaged table's notice show IN the section, the refusal judged in draft order with the fields it names marked, never in the shared refusal line); its Edge banding section on bandTypesDraft.ts
│                     (THE pure band rows: newBandRow, fromDraft, bandRowRefusal — an ADDED fault judged against the STORED band
│                     types (the bands', and, on a thickness change, the mortises', slots', face slots' and kerfs': fu 781), a name clash refused only when typed —, planBandTypes (library rows never enter it), rebaseBandRowsWithLibrary (bandLibraryDraft.ts); kind from `+ Add band type ▾`,
│                     never a select, P3; delete refused while used, `Used by N parts` in world parts); its Hardware section on hardwareTypesDraft.ts (`rebaseHardwareRows(rows, types, library, joint)` lives here; THE pure; `fromDraft` carries a bolt's declaration as it carries the markers (fu 1093), and the library's `Differs` note ignores it (`withoutBolt`, hardwareLibraryDraft.ts)
│                     hardware rows/refusals: name, clash, pack size, price, weight each (fu 522: in the project's units through `HardwareCtx.units`, empty = none, an untouched field keeps the stored pounds exactly; no field — `weighsAsHardware` — on a Domino- or dowel-marked type, whose stored weight is carried); delete refused while used, `Used by N — remove it from them first.`); CutList's Buying section A type marked `biscuit` (inv 55) shows the note `Counted from the biscuit joints` in MaterialsDialog (BI-R8: the plan named Hardware.tsx); `fromDraft` carries the marker through a kept row and `sameHardwareType` compares it (each tested). Likewise a type marked `dowel` (`Counted from the dowel joints`) and a type marked `cam` (fu 600: `Counted from the cam locks`; a cam type keeps its Weight each field).
│                     fu 405: the Hardware section also holds the browser LIBRARY (props `hardwareLibrary`, `hardwareLibraryReadFailed`; `SavePlan.hardwareLibrary`, written only when changed, failure word `your hardware library`): rows on hardwareLibraryDraft.ts (`initialRowsWithLibrary`, `hardwareRowNotes`: `Not in your library`, `Differs from your library`, `Same name as a project hardware type`, `Your library has another hardware type called "<name>"`; `libraryVersionOfHardware` for `Use library version`; `planHardwareLibrary` THE Save planner (a marked type is never written, a name clash skips that row's library write; a failed read writes none); `withAddedHardwareRow`), HardwareRow's `source`, `addToLibrary`, `from`, `rebaseHardwareRows(rows, types, library)`; a library row under `Your library` has `Delete` (aria `Delete <name> from your library`).
│                     fu 399: the Edge banding section holds the band LIBRARY the same way (props `bandLibrary`, `bandLibraryReadFailed`; `FreshStores.bands`; `SavePlan.bandLibrary`, failure word `your band library`): rows on bandLibraryDraft.ts (`initialBandRowsWithLibrary`, `bandRowNotes` (+ `woodMissing`: a custom wood not in the material library), `libraryVersionOfBand`, `planBandLibrary` (since fu 1039 the built-in is written under its own id, the remembered tape; an untouched one never reads Not in your library), `withAddedBandRow`, `rebaseBandRowsWithLibrary`, and fu 1041's `adoptableWood` (the ONE rule for a custom wood an edging brings in on Save, read by the Use library version gate and the Save) and `bandWoodsToAdopt`); `panels/libraryNames.ts` (fu 1042): `plannedLibraryNames` + `libraryClash`, the ONE planned-names view every library clash test reads (materials, hardware and bands: notes, plans and rebase); BandRow's `source`, `addToLibrary`, `from`; the wood label falls back to the material library before the raw id.
│                     AngleCuts (the Angles section: "+ Add ▾" — Taper, Miter, Miter both ends, Bevel, Chamfer —
│                     and one row per kind; joints on featured parts: `updateAngleCut`'s refusal reaches the row alert, a typed field's own
│                     error keeping its text), AngleField (DimensionField with a degree parse/format; max floored to 0.1°; `min0`, a mixed
│                     `null` value; optional `min` and `invalid`, fu 1099 (h): the Wedge turned field's range and its error text); Lean (the Lean section, upright parts only: Rake/Splay magnitude fields + direction selects, the Set select on a
│                     leaning part — `Square to the sides` / `Turned to the lean (one-cut ends)`, `mixed` when they differ, inv 59 —,
│                     the resultant/sightline readout, the position note, the stale-ends note (any selected part stale), `Level the ends` (every
│                     selected part, the store's `levelEnds(ids)`, fu 445 (1)), `Clear lean`; inv 57);
│                     Holes (the Holes section: "+ Add hole ▾" — Hole, Shelf-pin row, Hinge cup —, one row type; the `Hinge cup takes` select
│                     (fu 665, shown while the cup fits: `Link to <type>` per UNCOUNTED project type (`isCountedType`, fu 1015; a row's Takes likewise), `New Hinge type`, `Don't link`; default New Hinge type with
│                     no uncounted types, else the session's last linked type while it is still there (module state `lastHinge`, never the document), else
│                     Don't link), passed to the store's addHoleRows `link` (row, link, any new type in ONE edit); an edit refused
│                     when it ADDS a fault; Count 1→more seeds a pitch, chunk 1 R5; Tilt toward end / side with the Tilt end /
│                     Tilt side selects and the `off square · sightline` readout, retilt on a face/flag/along change only;
│                     Socket diameter + Bore leg sockets on an unleaned part with legs under it (a refusal in the red alert slot, a partial bore's
│                     note in a `link-note` `role="status"` slot below it, fu 452; each action sets both), the stale-socket note; round tenons:
│                     the checkbox `Tenon the legs (replaces their top tenons)`, on by default, and the stale tenon note per found leg);
│                     RoundTenons (the Round tenons section, after Holes, round tenons §4: one row per end — Top/Bottom upright, else Fu 1099 (b): a tenon's Wedges select (None / 1), then its kerf depth and width, `Wedge spreads along` (The width / The thickness), Wedge wood and Wedge fat end; adding a wedge takes the rect defaults and `wedgeSquareTo`; `Wedge turned` (AngleField, fu 1099 (h): the kerf's turn about the axis, `wedgeAngle`, bounded ±90°) and `Square to {Seat}'s grain` (button, or a note when already square); picking a spread clears the turn; every stored key rides an edit (`attempt` spreads the tenon); the grain note under the row (`roundWedgeGrainRisks`).
│                     Length min/max end —; `Add round tenon` with defaultTenon, withheld with its fault when the store would refuse it;
│                     Diameter, Length, `Shoulder … from the …`, `Seated in …'s socket.`, the kept-fault note, Remove; every decision
│                     the store's addTenon / updateTenon / removeTenon); RectTenons (apron tenons spec §4.2, hand-placed tenons spec §3–§5,
│                     inv 67: after Round tenons, inside EditLock. `Tenons · N`: per tenon its bench line, the five fields (Thickness,
│                     Width, Length, two SIGNED offsets toward the max faces, `tenonOffset`/`tenonPlace`), the shoulders, a kept-fault
│                     note, Mortise to fit (readout and disabled state from `mortiseToFitCheck`, the click's ONE decision, in a memo on
│                     `doc`), Remove, titled by its end; Add tenon while an end is free (defaults `defaultTenon`, W − 1/2" and min(1", L/3) floored to the
│                     grid; its grow note and disabled state from `addRectTenonCheck`, fu 749). `Mortises · N`: per mortise its bench line, Mortise station/inset/length/width/depth, a kept-fault note, Remove (a mortise half of a loose pair, inv 71: `for a loose tenon into <partner>` and its bench line, READ-ONLY, Remove only; the partner map from `looseLockedMortises` (the whole storage group, the store gate's reader) computed ONCE in RectTenons and passed down, LT-R9, Ruling 12; RectTenons.loose.test.tsx); Add
│                     mortise (Face/Along/From/Side, centred until typed, 1" × 1/4" × 1-1/16"). Every decision the store's; every word
│                     rectTenonText.ts'; through-tenons chunk 1: the tenon form's Wedges select, starting at None (a picked count's kerf depth and width from `wedgeDefaults`, imported from aprons.ts since fu 755, Add apron's Wedged sharing it), and a stored tenon's Wedges / kerf depth / kerf width fields; a mortise's Through checkbox, which restores the stored blind depth when turned off, with its refusals SHOWN in the field; haunched tenons chunk 2: the Haunch select (starts at `None`, TT-R16; `defaultHaunchSide` reads the WORLD part's frame, `withHaunchDefaults` keeps the group all-or-none) with Haunch length and stops-short fields, the group carried by a stored tenon's draft; the relation word on a seated tenon's line); RectTenons.test.tsx; Stretcher (stretchers §4, inv 60): StretcherSection (in the
│                     multi-selection panel for exactly two upright parts, inside its EditLock: Height — defaultHeight memoised on
│                     `pairSignature`, ruling T5c —, Rung size, Tenon diameter, `Add stretcher`, the store's refusal as the alert)
│                     and StretcherReadout (under Round tenons: the readout or the stale line and `Fit the stretcher again`, from
│                     stretcherOf in a memo; the last Add's link notes, held by Properties, ruling T5a); Stretcher.test.tsx;
│                     CamJoint (cam-and-bolt joint §4, inv 50): CamJointSection (in the multi-selection panel for exactly two parts,
│                     inside its EditLock: the joint line, the `Cam face` select, Fittings, `Add joint`, the reuse note, the planner's
│                     refusal, then the store's link notes; the plan memoised on pairSignature; the joint line names A's end as the
│                     Holes panel does, R15); CamJointReadout (fit again, fu 602: in the single-part panel after StretcherReadout, the stale line from camJointStaleFits, then B's lines from camJointStaleFrom (fu 609), memo on `s.doc`); on a fit or a tie the section's button reads `Fit the joint again` and Cam face and Fittings hide; CamJoint.test.tsx (the link notes stubbed, R16);
│                     BoxJoints (box joints §4, inv 61): BoxJointsSection (in the multi-selection panel for two or more parts, inside its EditLock:
│                     Finger width, Swap fingers, `Box joint the corners`, the notes held in section state); BoxJointOverlapNotes (joints on featured
│                     parts: the kept-overlap lines, `boxOverlapNotes(…)` in a memo, rendered by Properties between the Cuts heading and
│                     the cut rows; nothing when clear); BoxJointMisfitNotes (fu 980: one note per stale finger set of THIS world part,
│                     `boxJointMisfits` in a memo, gated on the part having a finger set, rendered right after BoxJointOverlapNotes); PartDiagram's fingerNotes;
│                     Dovetails (dovetails §4, inv 62): DovetailsSection (in the multi-selection panel for two or more parts, after Box joints,
│                     inside its EditLock: Slope — a DimensionField with the `1 :` prefix, a plain decimal parse, its range the planner's
│                     refusal —, Tails — TailsField, blank is Auto, inv 5's draft rules —, Swap tails and pins, the Joint select (`As
│                     they are` / `Through` / `Half-blind` / `Lipped`, default keep), the Lap and Lip fields (one LengthField: blank is Auto, a
│                     length in the document's units, more than 0; Lap disabled for Through, Lip enabled for Lipped and As they are) and
│                     the `Lip edges` select (Ends and top default / All round / Ends only; Lipped only), `Dovetail the corners`
│                     disabled only while a field fails to parse (the Lap field only unless Through; the Lip field only under Lipped or As they are); the store's refusal as the alert, the planner's notes held in section
│                     state) and DovetailsPart (the single-part section after Round tenons, only on a dovetailed part: each dovetail's
│                     cut-list line, a note per fault, Remove; joints on featured parts: the kept-overlap lines under the heading, `role="status"`,
│                     `dovetailOverlapNotes(…)` in a memo over [board, bandTypes], never a selector); DovetailBench (the bench pair on the cut list sheet, spec §5.2: figure A the
│                     tail board's face, figure B the pin board's end grain, side by side, each FIG_SHARE of the row with a viewBox FIG_W
│                     wide, so a label renders at PartDiagram's size; one scale; the FULL chain only when every label sits on its own span,
│                     on one row or two tiers, else SINGLE-VALUE mode — each distinct value once at its first span, ticks at every bound,
│                     the overall H on both figures; measured with labelWidth/packRow, never re-derived; the pair never wraps; a
│                     half-blind figure B draws a `.cutlist-bench-lap` band over [0, lap], its ticks run to the lap plane and its `lap`
│                     label sits on the outside face's row); fu 515: figure A carries the `stations` line as a `.cutlist-bench-note` under its
│                     svg (HTML, never measured, inv 19), each mark one `nowrap` `.cutlist-bench-mark` span (stationSpans) so the line
│                     wraps only after a comma, never at a mark's own hyphen);
│                     CutList renders a row's `benches` after its diagrams, under the same condition (a row without them renders as
│                     before); PartDiagram exports VIEW_W (the bench sizes its figures from it); DimensionField's optional `prefix`
│                     (text before the input, `.input-prefixed`; absent, the markup is exactly as before); the void store actions'
│                     refusals (Spec difference 2) shown as each section's alert, belonging to the part AS IT WAS (RoundTenons' TenonEnd
│                     pattern: any change to the part retires it) — AngleCuts' Add, Curves' Add, Profiles' Add, Banding's selects and
│                     menu, Properties' `+ Add cut` (AddCut) and a cut row's edit (its fields remounted from the stored cut); RefineDialog's
│                     kept line `Kept exactly as is: <name> (<reasons>), …` through keptLine (each name with its own `why`; copy review 2026-10-27);
│                     SplineMiters (splined miters §7.2, inv 68): SplineMiters (in the multi-selection panel for two or more parts, after Dovetails,
│                     inside its EditLock; renders nothing without a mitered corner (`miterCorners`): `N mitered corners`, Count, Kerf, Depth and the two
│                     PHYSICAL stops — `Stop at the long point` / `Stop at the other end`, the case-miter meaning under them — and `Across from inside` (fu 772), each blank for Auto; the
│                     store's `splineMiters` refusal as the alert, the success note built from the counts it returns, held in section state; `Spline again` (fu 771, store splineMitersAgain) and `Remove splines` with `N spline slots` (removableSplineCount), while a selected part holds a spline slot (then Slots and Spline material lead with `As now`, SPLINE_AS_NOW / KEEP_VALUE, fu 792, 793, the default; reset when Again goes, back to As now when it returns; Again's note is splinedThroughNote when Slots is Through), alone when no corner is offered; mounted for ONE part too, below MiterSlotsPart) and MiterSlotsPart (the single-part `Miter
│                     slots` list after DovetailsPart, only on a slotted part: each slot's bench line, read-only, with Remove — `removeMiterSlot`, C6);
│                     SplineMiters.test.tsx
                     KeyMiters (keyed miters §7.2, inv 69): KeyMiters (in the multi-selection panel for two or more parts, below SplineMiters,
                     inside its EditLock; renders nothing without a mitered corner (`keyCorners`), a keyCorners refusal shown with the button
                     disabled; `N mitered corners`, Count, Kerf, Depth (each blank for Auto) and `Key material` (`Same as the part` stores
                     nothing); the store's `keyMiters` refusal verbatim as the alert, the success note `Keyed N corners, M keys each` from the
                     counts it returns (no `M` when `perCorner` is null); any field change clears the notes; `Key again` (fu 806, store keyMitersAgain)
                     and `Remove keys` with `N key kerfs` (removableKeyCount), while a selected part holds a kerf (then Key material leads with `As now`, KEY_AS_NOW, fu 792; back to As now when Again returns), alone when no corner is offered; mounted for ONE part too, below MiterKeysPart) and MiterKeysPart (the single-part
                     `Miter keys` list after MiterSlotsPart, only on a keyed part: each kerf's bench line, read-only, with Remove —
                     `removeMiterKey`); KeyMiters.test.tsx
                     useRefusal.ts (fu 802): the four miter sections' refusal, shown only while the document it was said of is still open and unchanged
                     DowelMiters (dowelled miters §7, invs 50, 66): DowelMiters (in the multi-selection panel for two or more parts, below KeyMiters, inside
                     its EditLock; renders nothing without a mitered corner (`dowelCorners`), a refusal shown with the button disabled; `N mitered corners`,
                     Count, Diameter, Depth (each blank for Auto, AutoField from SplineMiters), Depths (fu 819: Auto / All the same / Each as deep as fits); the store's `dowelMiters` refusal verbatim as the alert, the
                     success note `Dowelled N corners, M dowels each, <d> × <2·depth>`; any field change clears the notes; `Dowel again` (fu 818, store
                     dowelMitersAgain, the same fields and note) and `Remove dowels` (store removeDowels, note `Removed N dowel holes`) with `N dowel holes`
                     (removableDowelCount), while a selected part holds a dowelEndRows row, alone when no corner is offered; mounted for ONE part too, in Properties); DowelMiters.test.tsx
                     BiscuitMiters (biscuits §8.1, invs 55, 68): BiscuitMiters (in the multi-selection panel below Dowel the miters, gated on two or more parts, inside its EditLock;
                     renders nothing without a mitered corner; a `biscuitCorners` refusal shows its sentence with the button disabled): Size (Auto, FF, H9, #0, #10, #20; AutoField from
                     SplineMiters) and Count (blank for Auto, 1 to 8); the store's `biscuitMiters` refusal verbatim as the alert; success note `Biscuited N corners, M biscuits each`
                     (no `M` when Auto gave the corners different counts); any field change clears the notes; BiscuitMiters.test.tsx. Properties' Miter slots list shows a biscuit slot
                     as a read-only row with Remove (biscuitSlotRow).
                     BiscuitJoints.tsx (butt biscuits §8, inv 70): BiscuitJoints (in the multi-selection panel after BiscuitMiters, inside the
                     same EditLock; renders nothing when buttJoints finds no offered joint; a whole-action refusal shows its sentence with the
                     button disabled): the count from the offered joints' kinds (buttJointsCount: `N joints`, `N joints: B butt, E edge` when mixed), Size (Auto, FF, H9, #0, #10, #20) and Count (blank for Auto, 1 to 24); the store's
                     `biscuitButts` note (buttBiscuitedNote: `Biscuited N joints`, the sizes when Auto used more than one or the one is H9 or FF, then each skipped
                     joint named, a reason given twice or more as one sentence listing its joints); FaceSlotsPart (Properties' `Biscuit slots` list after the Miter slots list: one read-only row per face slot,
                     faceBiscuitNote over faceSlotPlace (BB-R20), with Remove: the store's `removeBiscuitSlot`, one undo entry);
                     BiscuitJoints.test.tsx, Properties.biscuitSlots.test.tsx
                     SmallBiscuits.tsx (fu 860): `Auto may also use ☐ H9 ☐ FF` under both biscuit sections while Size is Auto; `useSmallBiscuits` their one state, read from
                     and kept by the storage singleton, never the document.
                     LooseTenonPicks.tsx (fu 674): the Tenon / Tenon material / Mortise ends selects, shared by LooseTenons and the Apron section's Loose tenon joint.
                     PanelFrame.tsx (fu 1223): the multi-selection panel's Frame and panel section, above Box joints: its fields (more with rabbets) and the one button; the note stands in the section's place, for the parts it was made for (`useDocBound`).
                     SlidingDovetails.tsx (fu 500): the multi-selection panel's section after LooseTenons: angle, depth, a stop at one end, cut and Remove; `SocketRow` is in Properties.tsx, `StoredTail` in RectTenons.tsx.
                     LooseTenons.tsx (loose tenons §7.4, inv 71): LooseTenons (in the multi-selection panel after BiscuitJoints, two or more parts,
                     inside the same EditLock; renders nothing when buttJoints offers no joint, but keeps showing a pending note or refusal (LT-R10,
                     Ruling 13); a finder refusal shows its sentence with the button disabled): `N butt joints`, Thickness, Width, Depth and Count
                     (AutoField from SplineMiters, blank for Auto, Count 1 to 24); the store's `looseTenonButts` refusal verbatim as the alert, its
                     note on success; any field change clears the notes; LooseTenons.test.tsx
│                     GlueUp.tsx (fu 556, stored glue-up spec §6): GlueUp({ board }), Properties' single-part `Glue-up` section after Lean, inside
│                     its EditLock: none → `Glue up from strips` (stores 2); one → CountField `Strips` (both bounds refused in the commit,
│                     GLUE_STRIPS_REFUSAL) and `Remove glue-up` (`glueUp: undefined`, a deleted key through treeEdit's ABSENT), the strip line from
│                     glueStrips on the CORE part; end grain / a sheet good → the ignored sentence and Remove only, nothing when none; GlueUp.test.tsx
│                     CountField (DimensionField, whole numbers; `value` is `number | null`, null = mixed (fu 407: shows blank, an untouched blur writes nothing); also the hardware counts, `Enter a whole number, 1 to 999`; optional onErrorChange, aprons);
│                     Apron (aprons §4, inv 66): ApronSection (in the multi-selection panel beside Stretcher, the same gate, inside its EditLock: Top,
│                     Width, Thickness, Dowels — CountField, 1 to 8 —, Dowel diameter, Depth in leg, Depth in apron, `Add apron` disabled while a
│                     field is refused; Top and Depth in leg memoised on pairSignature; the store's refusal as the alert) and ApronReadout (single-part
│                     panel: apronOf in a memo; the readout, or the stale line `role="status"` and `Fit the apron again`; the last Add's link notes held
│                     by Properties, ruling T5a); the tenon branch (inv 66): the `Joint` select (aria-label `Apron joint`; Dowels |
│                     Mortise and tenon) swapping the dowel fields for Tenon, Offset (its range alert derived from the current values) and
│                     Tenon length (defaultTenonOffset and defaultTenonLength memoised per pair, the length at that offset), Haunched, and fu 755's `Through` (hides Tenon length and drops its refusal; Add passes `through: true`) and `Wedged` (shown only with Through; `wedged: true`); a switch keeps the mounted fields' refusals; Apron.test.tsx;
│                     SelectionHardware (fu 407, exported `SelectionHardware({ ids, onNewHardwareType })`: the Hardware section for any multi-selection, mounted in Properties' GroupProperties after its `allParts` block (Properties.tsx ~575). Each selected id is a HOLDER (fu 1030): a part's typed entries, or an assembly's OWN list (its definition's `hardware`, never its parts'), so two copies of one assembly agree; one count field per type, mixed shows blank, `on <k> of <n> parts` / `Remove <name> from the selected parts` (`items` in both when the selection includes an assembly); writes through the store's `setSelectionHardware(ids, type, count, mode = 'all' | 'missing')`: one undo entry, no-op when nothing changes, refusals write nothing, 'missing' adds only where no TYPED entry exists, null removes typed entries only; an assembly path is written on its definition, once per definition, through `updateContainer`)
│                     Hardware (the Hardware section: `+ Add hardware ▾`, a count per type, `New hardware type…`; a part, an assembly or, with
│                     fu 405 (the library): both Add menus (`+ Add hardware ▾`, Hardware and SelectionHardware) end with the types `libraryPicks(project, library)` offers under the detail `From your library`; a pick calls `setHardware(…, adopt?)` / `setSelectionHardware(…, adopt?)`, which appends a validated copy in the SAME edit (one undo entry, the library unchanged), refused inside the action on a name clash or an invalid or marked type; `hardwareLibrary` arrives as a prop from App's state, empty after a failed read.
│                     nothing selected, the project — inv 55; reads `holderHardware`, whose arrays are STORED; subscribes to the document ONLY while the part has a link (the stored `doc` or null, fu 671), for the world part; READ-ONLY link lines
│                     `<Type> — <n> per hole × <holes> holes = <total> (row: …)`, or with a group `<Type> — 1 per 4 holes × 6 holes = 2, rounded up (row: …)` (`, rounded up` only when not a multiple; fu 666), edited in Holes); Holes' `Takes` block (a hardware type, two fields side by side per
│                     row (labels `<name> count` and `Holes per group`, accessible name `<name>: holes per group`; a typed 0 shows CountField's `Must be at least 1`), `setHoleHardware(boardId, rowId, type, count, per?)` (per omitted keeps, 1 removes, invalid does nothing), total `Takes <total> <type> in all`; empty note `Add a hardware type in Hardware first.`); PlansSheet's `Hardware`
│                     table (`Hardware | Count | Used by`, from `hardwareTotals`; no packs or prices; absent when the project has no hardware; `.plans-hardware` shares `.cutlist-hardware`'s table rules in styles.css, plus its header row);
│                     Curves (the Curves section: "+ Add curve ▾" — Arch, Half-round notch, Bow, Rounded
│                     corner, Rounded corners —; rows by derived kind; a Kind select (`curveAs`) whose options are judged ONLY while it has focus — never per render, every edit frame is one; refusalFor: half circle first, then an ADDED curve fault,
│                     then a hole into the waste) — on curveRefusal.ts (`profileFaultKey`, THE profile fault identity: an overlap by its
│                     `other`, R14; Draft, Control, HALF_CIRCLE, pastHalfCircle, holeRefusal, mortiseRefusal (fu 735: a curve or profile edit that ADDS a mortise fault is refused, judged by `mortiseFaults`; wired at every
│                     Curves and Profiles site, mortiseRefusal.test.tsx),
│                     refusalFor, optionReason: shared with Profiles; profileAddRefusal (fu 894 S5: THE fit decider for an ADDED profile, the
│                     Add menu's preset test and Stop it's, a sentence or null); b1: profileRefusal / profileFaultsBefore / curveEditRefusal — a curve edit
│                     that ADDS a profile fault is refused naming the profile, `Too tight for the roundover — reduce the roundover first.`;
│                     b2: an added stop-off reads `A stop on the roundover runs off the part — move it first.`);
│                     fu 1156 (d) (opening runs meet R6): an opening preset (Handhold, Recess, Cut-out, Pocket) whose centred default is
│                     stopped ONLY by a profile slides to a quarter of its length (min end first) and its detail says where; the Add curve
│                     menu's details wrap (styles.css `.add-curve`); openingPresetsSlide.test.tsx;
│                     Curves skips profiles and offers Rounded corner through the thickness only; joints on featured parts: Curves' and
│                     Profiles' `updateCurve` / `updateProfile` refusals reach the row alert or the typed field's own error (inv 5);
│                     Profiles (the Profiles section: "+ Add profile ▾" — a preset takes the FIRST edge its default fits, DEFAULT_PROFILE_EDGE first,
│                     and its detail names that edge (I1); withheld only when no edge fits; rows:
│                     Face, Side (hidden on a loop), Run (End to end / Stopped / All round; Stopped on any side since b2, B7 lifted), Stop side (b2,
│                     Stopped only, default the Side: on a two-side run Side moves only Start and Stop side only Stop (`moveEnd`); on a one-side
│                     run Side moves both ends (a2; an end it runs off is greyed) and Stop side onto an ADJACENT side moves the station nearer the
│                     shared corner (`moveNearer`, R5), onto the OPPOSITE side keeps the station shown as Start (R6) or the kept side's extent (R7);
│                     a moved end keeps the number it shows unless that adds an own fault, a moved through end is always seeded `min(3, L/4)` in
│                     from the corner; Face on a two-side run swaps Start and Stop; one `set`, one undo entry), Start/Stop (each from its own
│                     side's run dimension's min end; one side: the lower and higher
│                     station; a typed 0 or full length — as the field SHOWS it — is a through end, I2, on two sides only where `throughConsistent`;
│                     crossed ends refused on one side, two sides shown as stored), Profile (a change takes the new kind's default; options judged on focus, a refused one greyed with
│                     its reason, fu 388), the size, Depth (thumbnail), Fillet or Quirk (bead),
│                     Facing for asymmetric kinds (`Top: the edge` on a loop or two-side run); a fallen-back run's note by cause
│                     (`runsStraightNote(fallbackCause(…))`); an edit refused when it ADDS a fault to ANY profile on the part, the row's own
│                     in `PROFILE_REFUSAL` words, another's through `curveEditRefusal`)
├── styles.css        surface ROLES over --grey-*/--walnut-*; palette.test.ts pins contrast (4.5:1); `.input-prefixed` (a prefixed field) and `.cutlist-bench*`
│                     (the dovetail bench pair: no font-size on its text, inv 19; blackened and kept together in print;
│                     `.cutlist-bench-lap`, half-blind's lap plane: a dashed line as the baseline, the lap unshaded wood — fu 520)
├── App.persistence.test.tsx  App over the REAL storage adapter and jsdom localStorage (fu 871): load-is-not-a-save, kept/retried writes, delete, pagehide, another tab; re-imports the module graph per test (`fresh()`) because the adapter singleton keeps `available`
├── test-setup.ts     Vitest's setup file (`setupFiles` in `vite.config.ts`); not imported by anything else
├── layers.test.ts    CLAUDE.md's layer order over every production module's runtime imports (cleanup round, fu 889)
├── exports.test.ts   no new export without a production importer; today's set is `exports.allow.json`, which only
│                     shrinks (`UPDATE_EXPORTS_ALLOW=1` regenerates it, on purpose only)
├── textEntry.ts      `isTextEntry` (the ONE text-entry test, fu 9: typed-into inputs, textareas, editable content; R13 P4); `keepsKey` (THE window-shortcut guard: text entry keeps every key, a focused select unmodified printable keys and arrows, D13); `blurBeforeCanvasPress` (review V1: App's capture-phase pointerdown on `.viewport-stack` blurs a focused field before any tool or the gizmo reads the document; a canvas target only)
└── App.tsx           layout, autosave/restore, the ONE keydown effect (inv 27), `pending`, `committed`, `writeFailed`,
                      the pagehide/visibility flush and `watchProject` (inv 29), switchToken and `adoptProject` (inv 32), `.app-shell` inert behind any modal; `FEATURE_CHECK_FAILED` (the joinery
                      dialog REFUSED when checking features against joints throws, fu 244, P8); the dialog's site step calls `narrowSites(doc, …)` (fu 905 D4:
                      its `loose` passed to joineryEstimateUsd, so an already loose-tenoned site is not priced; the site list keeps it;
                      round 2: its `usesLoose` too, so the estimate prices the message's loose-tenons line)
```

## The `→ units` edge, file by file

The rule is `CLAUDE.md`'s ("a module imports `units` when it produces a string a person reads off the page, and not otherwise");
this list moved from there on 2026-10-29, its content unchanged (regrouped into three bullets).

- **Take it:** `cutlist.ts`, `diagram.ts`, `nesting.ts` (`formatLength`, so one dimension never reads two ways on one sheet) and
  `viewport/TapeTool.tsx` (`parseLength`, for the live preview), `viewport/LiveDims.tsx` (`formatLength`, its labels), `viewport/dimLabels.ts` (`formatLength`, the placed dimensions' labels, on screen and as Save image paints them, fu 622), and `placedDims.ts` (`placedDimLines`' sheet labels, `formatLengthBare`; inv 65), and so do `designCheck.ts` (a metric violation's `shown` copy,
  fu 355; its model `message` stays decimal inches), `sectionView.ts` (the section's heading), `dovetailBench.ts` (the bench
  drawings' strings, `formatLengthBare`), and the copy homes `bandText.ts`, `tenonText.ts`, `rectTenonText.ts`, `stretcherText.ts`, `roundStockText.ts`, `apronText.ts`, `boxJointText.ts`,
  `cornerText.ts`, `dovetailText.ts`, `plainWood.ts` (fu 652: what an uneven corner leaves plain, in the callouts), `stretchText.ts`, `alignText.ts` (fu 534: a guide target's option text), `splineText.ts` (splined miters: every slot and spline string), `looseTenonText.ts` (loose tenons, fu 674: every loose-tenon string — the cut-list row, Buying's labels, the planner's sentences, the panel's and Properties' words) and `biscuitText.ts` (a biscuit slot's place on its miter face, copy review fu 831; a face slot's centres; Biscuit the joints' too narrow and too thin lengths, fu 847), `wedgeText.ts` (fu 751: the Wedges row line, Buying's stock label and planing note; `formatLength`, `ceilToTick`), `pegText.ts` (fu 1057: the Pegs row line, Buying's stock label and planing note; `formatLength`, `ceilToTick`), `proudText.ts` (fu 487/499: the proud line), `projectPrices.ts` (fu 265: the price field's label and placeholder, Buying's project-price note; `currencySymbol`, `formatMoney`; fu 1136 (a): the size match key, `formatLength` at 1/64"), and `labels.ts` (part labels' strings) (`banding.ts` and
  `roundTenons.ts`, `rectTenons.ts`, `mortises.ts`, `looseTenons.ts`, `looseTenonPlan.ts`, `miterSlots.ts`, `miterSlotFaults.ts`, `biscuitSlots.ts`, `biscuitSlotFaults.ts`, `splines.ts`, `wedges.ts`, `pegs.ts` and `proud.ts` stay numbers-only).
- **Deliberately do not:** `viewport/liveDims.ts` (numbers only; `LiveDims.tsx` formats), `snapPoints.ts`, `row.ts` and `weight.ts` (numbers only; its strings are `cutlist.ts`' and
  `quantity.ts`'), and `jointClear.ts` and `jointOverlap.ts` (`jointClear.ts`' `CLEAR_WORDS` and `jointOverlap.ts`' notes name a
  feature and an end, never a length), and `dominos.ts` (the Domino catalogue prints nothing; it divides by a literal 25.4, `holes.ts`' `mm` precedent; the
  names it reads, `Domino 5 × 30`, are `looseTenonText.ts`').
- **A TYPE-only import of `Units` is not an edge:** `types.ts`, `geometry.ts`' `snapStep`, `roundTenons.ts`' `tenonStep`,
  `stretchers.ts`, `aprons.ts`, `boxJoints.ts`, `cornerPlan.ts`, `dovetails.ts`, `stretchPart.ts`; nor is `gridDensity.ts`' `isMetric` (the
  ground grid's ladder is a display choice of the project's units, not a string).

## Per-file rules not covered by an invariant

Files with an entry below (moved from `CLAUDE.md` 2026-11-01; add a file's name here with its rule): `snapPoints.ts`, `cutlist.ts`/`diagram.ts`, `bodies.ts`, `angleCuts.ts`, `AngleCuts.tsx`, `nesting.ts`, `SheetLayout.tsx`, `plans.ts`, `featureKeys.ts`/`planKeys.ts`, `pocket.ts`, `prompt.ts`/`concepts.ts`, `SettingsDialog.tsx`, `useGenerations.ts`, `store.ts`, `MoveTool`, `TapeTool.tsx`, `BoardMesh.tsx`, `Viewport.tsx`, `DimensionField.tsx`, `ProjectMenu.tsx`, `GuidesList.tsx`/`GuidePicker.tsx`, `Popover.tsx`, `styles.css`, `App.tsx` keys, `labels.ts`/`LabelsSheet.tsx`, `miterSlots.ts`, `biscuitSlots.ts`, `hulls.ts`, `section.ts`/`BoardMesh.tsx` slot cache keys.

**Test-only modules** (never import one from a module: it re-registers its suite): `treeFixtures.ts`, `dowelledMiterFixtures.ts`, `turnFixtures.ts`, `curveFixtures.ts`,
`sweepFixtures.ts`, `meshCases.ts`, `shakerTableFixture.ts`, `stoolFixture.ts`, `holesSquareCases.ts` (with `holesSquare.snapshot.json`),
`dovetailFixtures.ts`, `stretchFixtures.ts`, `camBoltFixtures.ts`, `camClearRims.snapshot.json`, `camJointFixtures.ts` (moved here from `CLAUDE.md` 2026-10-31), `hallTableFixture.ts` (AI curves), `jointCalloutFixtures.ts` (joint callouts), `boxJointsUnevenFixtures.ts` (uneven corners),
`featuredJointFixtures.ts` (joints on featured parts), `apronTenonsFixture.ts` (mortise-and-tenon aprons), `apronLooseFixture.ts` (loose aprons, fu 674), `splineFixtures.ts` (splined miters), `biscuitFixtures.ts` (biscuited frame), `looseTenonFixtures.ts` (loose-tenoned door frame, fu 674), `slotJoineryFixtures.ts` (fu 970's slotted, keyed and face-biscuited projects with plain parts added, `generate/joints/`), `roundTenonJoineryFixtures.ts` (fu 460's round-tenoned projects, `generate/joints/`).

Moved from `CLAUDE.md` on 2026-10-26, verbatim except that its pointers to this file now read "the tree" (the
annotated tree above); `CLAUDE.md` lists the files. Each is a rule (the invariants are in `docs/invariants.md`).

- **`miterSlots.ts`** (splined miters, inv 68): a part's stored `miterSlots` list is CANONICAL (C13: every slot `stationFrom: 'min'`,
  `insetFrom: 'min'` as the planner writes it; ordered by `end`, min first, then `station`; a THROUGH slot (schema 40) is written `{ id, end, through, insetFrom: 'min', inset, short, depth }` and sorts first at its end). **Write a list ONLY through
  `withMiterSlots`** (the loader, the planner, Remove and `mirrorMiterSlots` all do): `groupSignature` and `lowerMiterSlots` compare in
  stored order with no sort of their own, so a list written any other way reads two equal Shapes as different and splits a link.
  `miterSlotFaults` lives in `miterSlotFaults.ts`, never here (an import cycle through `frames.ts`).
- **`biscuitSlots.ts`** (butt biscuits, inv 70): a part's stored `biscuitSlots` list is CANONICAL, SIZE-INDEPENDENT (BB-R3: `face` rank,
  `from`, `along` rank, `alongFrom`, `station`, then the remaining fields in declared order; never a key that needs the part's sizes, or a
  resize would leave the list out of order and the next load would rewrite it). **Write a list ONLY through `withBiscuitSlots`**, which
  keeps the slot OBJECTS and rewrites no field (BB-R4: identity feeds memos and treeEdit's change tests); a NEW slot is built in the
  declared field order by its constructor (`copyBiscuitSlot`, the loader, `worldFaceSlot0`). Imports only `types`, `geometry.ts`,
  `miterSlots.ts` and leaf helpers, NEVER a `*Faults` module (BB-R1: `biscuitSlotFaults.ts` and the other deciders import it). It prints
  nothing (no → units edge): the words that read it (`faceSlotEndRefusal`, `faceBiscuitNote`) are `biscuitText.ts`'.
- **`hulls.ts`**: a LEAF (types, `geometry.ts`, `holes.ts` only). Never import `mortises.ts`, `holeFaults.ts` or `miterSlots.ts` from it;
  the hull math, `prismPlanes` and `clipSegment` moved here verbatim from `mortises.ts` so mortises and miter slots share them without a
  cycle. `endCutOf` likewise moved to `angleCuts.ts` (a leaf), and `roundTenons.ts` re-exports it, so old import sites stay valid.
- **`section.ts` / `BoardMesh.tsx` slot cache keys**: a slot is cut out of the caps and drawn as edges but is NOT in `partGeometry` or the
  meshes, so `geometryKey` and `boardUVSignature` never see it. `sectionCaps`' local cache keys on `capGeometryKey` (`geometryKey` plus
  `miterSlotSignature`), and BoardMesh's edge and cap memos take `slotSig` as a dep; each is `''` on a slot-free part, so every other key
  is byte for byte as before. A new cache over caps or edges takes the same tail; never add slots to `boardUVSignature` (inv 15).
  Key kerfs (inv 69) take the same tail: both caches append `miterKeySignature` after `miterSlotSignature` (`''` on a key-free part).
  Face biscuit slots (inv 70) take it too: `capGeometryKey` and BoardMesh's `slotSig` append `biscuitSlotSignature` (`''` face-slot-free).
- **`labels.ts` / `LabelsSheet.tsx`** (part labels spec §6): `labels.ts` is the ONE home of label strings and sticker-sheet
  geometry. Glue-up piece stickers (fu 563) come ONLY from `buildPurchase`'s `glueUps` out array with the App's `shop` (the sheet's
  prop, as `CutList`'s), never a second glue-up rule: the stickers name exactly what Buying cuts. A label's number is `CutListRow.number`, never recounted; its size is ONE `formatSize` over the row's cut length and
  width and the group's thickness (never `row.dims` plus a thickness: a metric `row.dims` already carries ` mm`). The sheet formats
  nothing; each paper is a named `@page` at margin 0, and the cells carry the stock's own geometry in its own unit. The chosen stock
  is remembered (fu 529, `storage.getLabelStock`): the sheet adopts it when the read resolves unless the user chose first (the
  `chosen` ref; a late read never undoes a choice), an unknown id keeps the default, and only the user's change writes. A typed stock (fu 528, `Custom`) is judged ONLY by
  `customFault` (a field's refusal, inv 5; a stored one that no longer fits is ignored), stored in inches through
  `storage.setCustomLabelStock` (exactly the nine geometry keys), and its fields' class is `labels-custom-fields`, never
  `labels-custom` (the sheet wears `labels-<stock id>`).
- **`snapPoints.ts`**: construction lines live here too: `lineCrossings(guides, extent)` (exact `===` crossings, `SnapOwner.cross`), `guideCandidates` (the ONE guide-owned list both tools offer: points plus crossings; `guideSnapPoints` is points only), `canonicalLine`/`sameLine`, `tapeLineFor` (the ONE decider both Enter sites call), `ownedByGuide`. Local→world is `position[axis] + toWorldOffset(board, axis,
  local[axisFrame(board)[axis].dim])`, then `leanMap(board).apply` for a leaning part (`fromWorld` inverts it — exactly only for an unleaned part). `pointToLocalXYZ` and `solidWorldBox` are
  CENTRE-relative and both look like they do this — using either puts every point off by
  half the board, plausibly. Pin with a rotated, non-flat pose. `towardFor` is the tape's
  ONE direction source (preview and commit); a locked axis wins over a hover, never falls
  back to it.
- **`cutlist.ts` / `diagram.ts`**: a group's key is its rows' key prefix (`groupFields`; fu 54). Format from `cutShape`, never from stored
  `across`/`offset`/`width`/stops (fu 192). The cut list accumulates EXACT stock, never
  qty × rounded dimensions, and ignores cuts (stock, not remainder). `storedAsShape`
  returns an already-aligned cut as the same object.
- **`bodies.ts`**: read bodies and edges through `partGeometry` wherever it runs per frame or per part (snap
  points, drawings, BoardMesh). Its results are SHARED between parts with one `geometryKey`, deep-frozen:
  never mutate them. The key is board-local (dimensions, cut geometry, angle cuts, hole rows) — no pose — and carries each
  angle cut's and hole row's ID (why: the tree).
- **`angleCuts.ts` field conversions**: the row's fields carry STORED values — a miter/bevel its slope ratio, a chamfer
  its legs, a taper its stations and depths — never re-derived through `atan`/`tan`, so an edit of side, end or face keeps
  a 45° cut at depth = run exactly. Degrees exist only in display and typed input, and reach a writer only through
  `miterRatio`. A reader returns null for a stored line its row cannot represent (an offset bevel line; a line that
  never reaches 0 inside the part) — the row then shows the bench line and Remove, never a control that would rewrite it.
- **`AngleCuts.tsx`**: every hook sits above every `kind` branch (a fixed crash class). Every refusal reads `Removes more
  than the <dimension> — reduce the <control> first.`, is decided before `updateAngleCut`, and leaves the select on the
  stored value. A menu preset whose default would be refused on this part is withheld, not added and then refused.
  A chamfer row that converts (`stoppedChamferOf`) shows `Make it stopped` (fu 894): disabled with `profileAddRefusal`'s
  reason when it would not fit (fu 388), else the store's `stopChamfer`, ONE undo entry; its refusal in the row's alert.
  A cut a later resize pushed past its part is KEPT and noted (`… at this size.`); an edit is refused only when it would
  overrun by MORE than the stored cut does (fu 296, the holes/curves precedent).
- **`nesting.ts`** takes `doc.boards`, NEVER `CutListRows`; too-big parts go in
  `unplaceable`, never dropped. The word `turned` rides on `dims` (inv 19).
- **`SheetLayout.tsx`** is the only caller of `fitLabel`'s `requireDetail`; the tier
  decision stays in `fitLabel`, not as a panel override. The sheet key list is NOT an
  `<ol>` (the number comes from `nextIndex`, not DOM position; fu 162). A part that cannot hold even its NUMBER
  (`holdsIndex`) is a callout (fu 96): its number in a row outside the drawing, the row only when used, so a drawing with no
  callouts keeps its viewBox (the layout: the tree). A long leader across another part is accepted (the user's ruling).
- **`plans.ts` keying**: a STORED part (container id + part id) is keyed by the first trio that keys it (`claimed`; fu 381(4),
  the user's ruling: no duplicate labels) — only assembly trios can share one.
- **`featureKeys.ts` / `planKeys.ts`** (feature callouts): a key line is built only in `partFeatures` (its sources: the tree), never in the panel. A tag sits only on a segment `drawView` tagged for its feature (inv 16); tagging never changes a segment, its order
  or the visible/hidden split (`drawingIdentity.test` hashes the drawing with tags stripped). Angle cuts are tagged by
  plane membership (`keptHalfSpace`'s plane is `n·x + d = 0`), so `bodyEdges` is untouched. Joints (joint callouts) are tagged too: a
  tenon by its round surface, a dovetail and a box joint by their zone — never by a curve id (dovetail outlines are straight), and never an edge on another cut's region (a through groove stays the groove's). A part's features are keyed by the innermost
  LISTED assembly's trio (`keyed`), so each feature once per sheet (view order, merging and pushing: the tree).
- **`pocket.ts`**: `pocketFor` stores each of its OWN numbers within EPS of a 1/64" or 0.1 mm grid point AS that point's float
  (`onGrid`, dyadic first; fu 216; why: the tree). A `storedAsShape` re-store after it is off-grid but deterministic (fu 382); never snap after it, and
  never round the row key instead.
- **`prompt.ts`**: a batch concept rides in the USER turn, never in `SYSTEM_PROMPT`, which
  must stay a fixed prefix. `Concept` lives in `prompt.ts` so it never imports
  `concepts.ts`. **`concepts.ts`**' parse is all-or-nothing (never mixes planned and
  built-in concepts).
- **`SettingsDialog.tsx`**: a new key is shape-checked and verified with one free
  `GET /v1/models`; 401/403 refuses, anything else saves with a note. **There is
  deliberately no prefix rule.**
- **`useGenerations.ts`**: auth or cancel during planning starts no run; a cancel landing
  as planning resolves is caught before the runs (its test asserts run CALLS).
  A failed run's cost comes from `spentOnFailure` (run.ts; Refine too): a `RunFailed`'s usage or the calls before a rethrown
  error, null when nothing was spent; every spent cost prints through `formatCost` (`< $0.01`, never `≈ $0.00`; fu 168).
  A finished design's untouched built-in takes the remembered tape's price and length allowance (`withRememberedTapePrice`)
  AFTER `runGeneration` judged it and before `createProject`, the library read at write time through `optsRef` (fu 1044).
- **`store.ts`**: `copyInRow` and `duplicateBoards` share `copyBoard` so they cannot drift.
  `undo`, `redo` and `deleteBoards` are refused while `gesturing` (fu 208/209: mid-drag they lost or merged the drag's entry).
  `setKerf` refuses a kerf outside [0, 1) (fu 98; why: the tree); `setGlueWidth` / `setGlueLength` outside [0, 1) / [0, 12) (fu 557).
  `edit()` refuses a document holding a non-finite number (`allFinite`, code review R4): JSON stores it as `null` and the loader
  then refuses the project. Typed text cannot produce one (`parseLength` reads non-finite text as unparseable); this is the backstop.
  `unlinkBoards` prunes a Shape left with no user (S2), as every other `dissolveShapes` caller does; since fu 905 round 2 it calls
  `treeEdit.ts` `unlinkParts`, THE document function joinery's loose build shares.
  `tapeAxis` is NOT a held point (an enum cannot go stale; do not give it clearing rules).
- **`snapPoints.ts` (round 2):** `lineDir` and `lineSpan(line, extent)` are the parameter home for every line: an AXIS line's parameter is the WORLD coordinate along it (range `[-extent, extent]`), an oblique line's is the distance from `at` along `lineDir` (clipped against the box, `null` when it misses). `heldRoot(p)` (`p.base ?? p`) and `heldBoard(p)` are what every held-point judgement reads (inv 24): **never read `p.owner` or `p` directly in a held-point clause**, or a stepped anchor or a face hit is judged by the wrong thing. `SnapKind` gains `'line-face'` and `'offset'`; `SnapOwner.board`, `SnapPoint.base`, `sameSnapPoint` compares both; `CROSS_TOLERANCE`; `lineCrossings` keeps axis × axis on its exact path.
- **`snapPick.ts`**: `pickSnapPoint` stays screen-space nearest, on purpose, a screen tie (within `SCREEN_TIE_PX`, 0.5 px; fu 1047) going to depth, nearer the camera first; `pickOnLine` (THREE-free) slides along a construction line (closest approach to the cursor ray, the along-line coordinate rounded by `snapToGrid`; a ray parallel to the line offers nothing; the slide point is clamped to the drawn end `±SCENE_EXTENT`, so a cursor within the pick radius of the end gets a point AT the end and one farther past it gets none); `pickGuided` composes them: a discrete candidate within the radius always wins, the slide only when none does. **`closestOnLine`** is the ONE closest-approach of the cursor ray to a line (axis or oblique, `t` clamped to the drawn extent, `at` UNROUNDED), shared by `pickOnLine` (which then rounds `t`, inv 25) and **`pickGuide`** (fu 591; never rounds: selection is not placement). `pickGuide` returns the id of the guide under the cursor within `PICK_RADIUS_PX`: a guide POINT in reach beats EVERY line whatever the screen distances (a point on a line is otherwise unclickable; `pickGuided`'s rule; browser check 2026-10-30), by its projected position, never occluded (its marker draws `depthTest: false`), nearest wins, a tie to the nearer depth; only with no point in reach, a line by its projected `closestOnLine` point, dropped when deeper than the caller's occluder depth + `DEPTH_EPS` (NDC, from the same `projectorFor`), nearest wins, a tie to the nearer depth.
- **`MoveTool` / `moveCandidates`**: pre-grab candidates are the SELECTED parts' points,
  post-grab the UNSELECTED parts'; a selected part is never a target; guides are targets
  only, never grab sources. Its dep list is inv 15's failure mode.
- **`TapeTool.tsx`** subscribes to `tapeAxis`; locked with nothing typed draws the PREVIEW of the construction line Enter would place
  (`ConstructionLine` with `preview`, construction-lines spec; this reverses the cardinal round's "draws nothing"). Its anchor and hover pick through `pickGuided`. A click while locked re-anchors and keeps the lock.
- **`BoardMesh.tsx`**: its `stopPropagation` is load-bearing (a toggle reaching two solids
  is a no-op); `selectable` is required so Move's commit click cannot select its target. A part's solid meshes and its
  section cap carry `userData.sloydPart` (`isPartMesh`), GuidePicker's occluders; the empty-solids ghost gets an explicit
  EMPTY `userData` (R3F skips an `undefined` prop and would leave a stale tag), so a line behind a ghost stays clickable.
  Its lines are TWO geometries from ONE memo (one point build, split, never computed twice; the edge memo's dep list, `slotSig`
  included, inv 15): `edges` (body edges and glue lines) and `featureLines` (hole rims, mortise mouth/step/exit, miter slot
  mouth/walls/floor; null on a part with none). In X-ray (the `xray` prop, from Viewport) the SELECTED, unfaded part's feature lines draw
  ON TOP (`depthTest={false}`, `XRAY_FEATURE_RENDER_ORDER` above `FADED_RENDER_ORDER`, still section-clipped); its body edges and glue
  lines stay depth-tested, and outside X-ray `featureLines` takes exactly the edges' material (SM-R16). Amended by fu 830: a hole that
  `drawsVoid` has its rims in a third set, `holeLines`, always depth-tested; in X-ray the selected, unfaded part draws those holes as
  faint voids (`holeVoidGeometry`; `GreaterDepth`, no depth write, a -1/-4 polygon offset, `BackSide`, `XRAY_VOID_RENDER_ORDER` -2
  before the faded parts; never picked, no shadow, section-clipped). A faulted hole's rims stay in `featureLines`. A FADED part's drawn halves (splines, keys, loose tenons) draw at `FADED_HALF_RENDER_ORDER` -1.5 (fu 1103): after the voids, before every faded part, so a part seen straight on never hides its own halves by the depth sort. A faded half takes NO polygon offset (its slope term, near edge-on, pulled the mouth face over the edge lines); an opaque half keeps -1/-4. A selected part's LINE colour
  (edges, feature lines, cap outline) is `edgeContrast.ts` `selectedEdgeColor(color)`, dark or light by WCAG contrast with the wood;
  `SELECTED` stays the emissive glow only (SM-R15).
- **`Viewport.tsx`**: the projection swap re-frames only once `controls.object === camera`,
  or it aims the new camera at the origin. A pending saved-view pose (`setCamera`) REPLACES that projection swap's re-frame
  (a swap a view restore caused must not re-frame over the saved pose); `up` is never written.
- **`DimensionField.tsx`**: min/max REFUSE out-of-range input, never clamp. A mixed field emptied after typing is untouched (fu 210). Enter commits
  and blurs (fu 212); a refused entry keeps focus. `onCommit` may return a refusal MESSAGE (a string): the field shows
  it as its OWN error (same element, role and `aria-invalid` as min/max), keeps focus and the typed text, and keeps it
  until its own next commit or an external resync — no sibling clears it (AngleCuts' Angle fields: fu 339). The optional
  `prefix` (dovetails: the Slope field's `1 :`) is text BEFORE the input, never part of the typed text; with no `prefix` the
  markup is exactly as before (the input is the same element, its handlers unchanged).
- **`ProjectMenu.tsx`**: deliberately not an ARIA menu. The arm/disarm swap renders a
  `<button>` at the same sibling index in both branches — giving either a `key` breaks
  focus. Rendered only when `libraryAvailable`. A duplicate error's cause is read off
  `storage.available` (the ADAPTER flag, never React's `available`; fu 159). A row click closes the menu at once; a failed open
  reopens it on that row with the message, focus on the caret (fu 35; `onOpen`: the tree). Escape focuses the
  caret before closing (fu 152).
- **`GuidesList.tsx`** (reversed by fu 591, selectable guides spec §2: it HAS a selection model, over the store's `selectedGuideIds`, never `selectedIds`). A row's text is a select button (`aria-pressed`, the selected-row style, Shift/Ctrl/Cmd toggles through `isToggleModifier`, as PartsList); its eye (`EyeIcon`) is `setGuideHidden`; a hidden row is dimmed and its select button disabled (a hidden guide is never selected, inv 43). A click in a line's `DimensionField` or on × never selects; × is `removeGuide(id)` → `removeGuides([id])`. Properties stays board-only: with a guide selection it shows its empty state plus one line naming the count and the keys. An AXIS line's row is `Line along X` plus its two fixed coordinates as `DimensionField`s (`allowNegative`, labelled by axis); a commit is `moveGuideLine`, and a REFUSED one (a duplicate of another line) returns the string `That line is already there`, which the field shows as its own error through `DimensionField`'s refusal channel (the plan's ruling; the spec's "resyncs" was the field's behaviour for a numeric refusal). An OBLIQUE line's row is text (`Line through 1", 2", 3" and 4", 5-1/2", 6"`, `formatLength`) with no fields; a guide point's row is unchanged.
- **`GuideLines.tsx`** (construction lines): each line is its own drei `Line` (`ConstructionLine`; not one batched `LineSegments`), `±SCENE_EXTENT` on its axis, dashed in `OriginAxes`' `AXIS_COLOR` with the dash held constant on screen (`dashScaleForScreenPeriod`, fu 27), depth-tested, `raycast={() => null}`: never a RAYCAST target (`THREE.Line`'s threshold makes a poor hit target, inv 21); a line is SELECTED by a screen-space pick instead (`GuidePicker` → `pickGuide`, fu 591, spec §2), not clipped by the section. It and `GuideMarkers` draw `visibleGuides` only (inv 43). A selected line (`ConstructionLine`'s `selected`) draws at `SELECTED_OPACITY` 1 and `SELECTED_WIDTH` 2.4 (placed `PLACED_WIDTH` 1.2, preview `PREVIEW_WIDTH` 1.6), still dashed; a selected guide point gets a full-size `SnapMarker` over its resting one. Neither emphasis is drawn in Save image's clean frame (`emphasise`). Mounted beside `GuideMarkers` when `showGuides && explode === 0`. A line exactly in the ground plane (`y === 0`, X or Z) is lifted by `OriginAxes`' `GROUND_LIFT` for display only. **An oblique line** (round 2, `{ line: NewLine }`) draws only its `lineSpan` segment inside the box, in `OBLIQUE_COLOR` (`#8a7fb0`); one with BOTH ends at `y === 0` takes the same display-only lift (spec §2.5: round 1's rules; Amended A11). The tape preview renders any `NewLine` the one decider returns.
- **`GuidePicker.tsx`** (fu 591, spec §4): renders nothing; mounted while `explode === 0` (`guides` = the Guides toggle), listening only while `tool === 'select'`; picks placed dimensions too, value, then guide, then dimension line (fu 618). A press on the length ALREADY selected drags its line (fu 616): it stops the press, so neither OrbitControls nor R3F has it, captures the pointer, holds the camera controls off, begins the store gesture past the click slop and swallows the click it lets go into; every way out runs `endDrag`. Capture-phase `pointerdown`/`click`/`dblclick` on the CANVAS: R3F listens bubble-phase on the wrapping div, so a capture listener at the canvas runs first and its `stopPropagation` keeps a guide hit from reaching a part's `onClick` or `onPointerMissed` (the ONE decision per click, spec §4.1; `watchClickPairs`' own capture listeners on the canvas still run). A click must not travel past `CLICK_DRAG_SLOP_PX`; a hit is `selectGuide(id, isToggleModifier(e))`; a miss does nothing (R3F proceeds). A `dblclick` is stopped iff the click before it hit a guide (else it opens an assembly or runs `clearOnMiss`). The pick runs first with no occluder (an occluder only ever removes lines), and only when a LINE wins re-runs with the occluder: the first `isPartMesh` hit under the cursor (its own section-aware raycast, inv 51), its depth taken `OCCLUDER_BEYOND_INCHES` (1/16") beyond the hit so a line ON a face stays pickable. Hover: one pick per animation frame, the cursor written only on change, none while a button is held.
- **`PlanFigure.tsx` / `PlansSheet.tsx`** (round 2 §6): `PlanTrio` memoises `trioMortiseTenons(parts, bandTypes)` (fu 714) beside `fingerCorners`, off the TRIO'S OWN parts, and passes each keyed part a lookup that answers ONLY when BOTH halves' parts are in `keyed` (a half whose partner is keyed in another trio keeps its plain line); `mts` is a `features` memo dep. `PlansSheet` passes nothing new. `PlanTrio` also takes an optional stable `slotJointOf(partId, slotId, family)` (slot joint callouts: `planSlotJoints(doc, null)` for the piece, one per definition for the assemblies, memoised on `doc` in `PlansSheet`, a `features` memo dep like `relationOf`, so the Explode slider never recomputes the keys; pinned by a call-count test). The sheet's "Construction lines" checkbox is a `useState` (off by default, never the document), disabled with no lines. `PlanTrio` takes an optional stable `lines` array and draws it in the piece's THREE orthographic views only (`ConstructionLines`, one `plan-construction` chain-line path per view from `planLines`); **nothing else passes `lines`**: not the assembly figures, the ISO or the section figure. It adds nothing to dimensions, keys, balloons or bounds, so ticking it never re-lays out the sheet; unticked, the SVG is byte for byte as before (pinned). Keep the array stable (the trio is memoised).
- **`TapeReadout.tsx` (round 2):** Shift+Enter steps the anchor (a `kind: 'offset'` point whose `base` is the ROOT, never a stepped point) and adds nothing to the document; with nothing typed it does what Enter does. Enter with no lock and nothing typed, on a hover, places a line through both points via `tapeLineFor(anchor, axis, typed, hover)`. App's window Enter branch accepts Shift (it excludes Ctrl, Meta and Alt only). D (placed dimensions, inv 65) is the third key forced in its `onKeyDown`, taken only while the box is EMPTY, through `store.ts` `keepTapeDimension`, the ONE action App's D branch also calls.
- **`Popover.tsx`**: focuses the trigger BEFORE running an item (App records the opener);
  Escape is bound on its subtree with `stopPropagation`, never on window (inv 27).
  ProjectMenu keeps its own copy, with the same fu 250 guard (the tree).
- **`styles.css`**: rules read surface ROLES (`--surface`, `--control`, `--rule`, `--ink`…),
  never raw `--grey-*`/`--walnut-*`; grey chrome re-points the roles in one context selector.
- **`App.tsx` keys**: plain and Shift+H match by `e.key`; only Alt+H by `e.code === 'KeyH'`;
  Ctrl/Cmd+H is unbound. Escape's ladder: grabbed → tapeAxis → tapeAnchor → tool → open assembly → guide selection
  (fu 591). With a guide selection, Delete/Backspace is `removeGuides` (after the `grabbed`/`tapeAnchor` early return) and H /
  Shift+H are `hideSelectedGuides` / `hideOtherGuides`; with a part selection every key is as before; Alt+H is `showAll` (both).

Lint (decision D11, R14): `eslint.config.js` — the React hooks rules ONLY: `rules-of-hooks` an error in `npm run build`,
`exhaustive-deps` off (a report, `npm run lint:deps`: 56 deliberate partial lists, triaged in fu 885). Babel's parser reads
TypeScript (`parserOpts.plugins`; TypeScript 7 has no JavaScript API for `@typescript-eslint/parser`).
Deployment scaffolding: `Dockerfile` (base images pinned by tag and digest, R17; refresh steps in its comment),
`docker-compose.yml`, `nginx.conf`, `security-headers.conf`.
