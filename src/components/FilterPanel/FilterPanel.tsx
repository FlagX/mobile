import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    TouchableWithoutFeedback,
    TextInput,
    useWindowDimensions,
    ScrollView,
    Modal,
} from 'react-native';
import { useUnitConverter } from 'incyclist-services';
import { FilterPanelProps, SearchFilter } from './types';
import { ButtonProps } from '../ButtonBar/types';
import { Dialog } from '../Dialog';
import { ChipSelect } from '../ChipSelect';
import { colors } from '../../theme';
import { useLogging } from '../../hooks';
import { Icon } from '../Icon';
import { isFormattedNumber } from '../../utils/formattedNumber';
import { editTextInPlace } from '../../utils/keyboard';
import { normalizeNumberInput } from '../../utils/numberInput';

const APPLY_DEBOUNCE_MS = 300;

/**
 * Helper to generate descriptive text for active filters
 */
const getFilterPills = (f: SearchFilter, routeSourceLabels?: Record<string, string>): string[] => {
    const pills: string[] = [];
    if (!f) {
        return [];
    }

    if (f.title) pills.push(`*${f.title}*`);
    if (f.contentType) pills.push(f.contentType);
    if (f.routeType) pills.push(f.routeType);
    if (f.routeSource) pills.push(routeSourceLabels?.[f.routeSource] ?? f.routeSource);
    if (f.country) pills.push(f.country);
    if (f.distance?.min) pills.push(`dist:>${isFormattedNumber(f.distance.min) ? f.distance.min.value : f.distance.min}${isFormattedNumber(f.distance.min) ? f.distance.min.unit : ''}`);
    if (f.distance?.max) pills.push(`dist:<${isFormattedNumber(f.distance.max) ? f.distance.max.value : f.distance.max}${isFormattedNumber(f.distance.max) ? f.distance.max.unit : ''}`);
    if (f.elevation?.min) pills.push(`elev:>${isFormattedNumber(f.elevation.min) ? f.elevation.min.value : f.elevation.min}${isFormattedNumber(f.elevation.min) ? f.elevation.min.unit : ''}`);
    if (f.elevation?.max) pills.push(`elev:<${isFormattedNumber(f.elevation.max) ? f.elevation.max.value : f.elevation.max}${isFormattedNumber(f.elevation.max) ? f.elevation.max.unit : ''}`);
    return pills;
};

/**
 * Internal Input component with numeric validation. Applies its value live, debounced, as the
 * user types - no separate commit button (a prior version had one; a UX consult on real-device
 * testing found it was the only such control in the app and recommended removing it in favor of
 * this debounce, since a full-screen filter dialog has no live list behind it for an in-flight
 * value to look wrong against - the footer's live result count is the feedback). `onBlur`/
 * `onSubmitEditing` flush the pending debounce immediately, so leaving the field (including via
 * the keyboard's own submit action, where the platform provides one) never leaves a typed value
 * uncommitted. Out-of-range values are silently clamped to `max` rather than shown as an error -
 * the clamped value and the value the user typed select the same routes, so blocking it would
 * only frustrate for no benefit. A genuinely unparseable value still shows an error border.
 */
const FilterInput = ({ value, placeholder, max, fieldName, onValueChange, large, logEvent, onFocus }: any) => {
    const [localValue, setLocalValue] = useState(value?.toString() ?? '');
    const [error, setError] = useState(false);
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // The value applied by the debounce comes back here. If it means the same number as the typed
    // text, the text stays: written back, "12," would lose its separator and the next "5" give 125.
    useEffect(() => {
        setLocalValue((prev: string) => (prev !== '' && Number(prev) === value) ? prev : value?.toString() ?? '');
    }, [value]);

    useEffect(() => () => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
    }, []);

    const commitValue = (cleaned: string) => {
        if (cleaned === '') {
            setError(false);
            onValueChange(undefined);
            return;
        }
        const val = Number(cleaned);
        if (Number.isNaN(val)) {
            setError(true);
            return;
        }
        const clamped = max !== undefined ? Math.min(Math.max(val, 0), max) : Math.max(val, 0);
        setError(false);
        if (clamped !== val) setLocalValue(clamped.toString());
        onValueChange(clamped);
        logEvent({ message: 'text entered', field: fieldName, value: clamped, eventSource: 'user' });
    };

    const handleChange = (text: string) => {
        // A keystroke that leaves no number (e.g. a second decimal separator) is refused
        const cleaned = normalizeNumberInput(text);
        if (cleaned === null) return;
        setLocalValue(cleaned);
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => commitValue(cleaned), APPLY_DEBOUNCE_MS);
    };

    const flush = () => {
        if (debounceRef.current) {
            clearTimeout(debounceRef.current);
            debounceRef.current = null;
        }
        commitValue(localValue);
    };

    return (
        <View style={styles.flexInputWrapper}>
            <TextInput
                disableFullscreenUI={editTextInPlace()}
                style={[
                    styles.input,
                    large && styles.inputLarge,
                    error && styles.inputError
                ]}
                value={localValue}
                onChangeText={handleChange}
                onBlur={flush}
                onSubmitEditing={flush}
                onFocus={onFocus}
                placeholder={placeholder}
                placeholderTextColor={colors.disabled}
                keyboardType="numeric"
                testID={fieldName}
            />
        </View>
    );
};

/**
 * Select component with a `Modal` dropdown overlay - used by the tablet inline panel for
 * Country/Content/Type/Source. The list used to be a `position: 'absolute'` + `zIndex` overlay,
 * but that only reorders siblings sharing the same parent — it can't guarantee priority over a
 * completely separate sibling subtree (e.g. RoutesPage's route list, sitting below FilterPanel in
 * the same column). With 20+ options the list visually overlapped that sibling, and swipes meant
 * for the list were captured by the sibling's own ScrollView instead. `Modal` owns its own native
 * window layer, so it reliably wins both paint order and touch priority regardless of what else is
 * on screen.
 *
 * The phone dialog no longer uses this component for Country - a large option count in a short
 * dialog body reads better as its own full-screen picker (`CountryPickerDialog` below) than as any
 * kind of dropdown squeezed into the remaining space.
 */
const FilterSelect = (props: any) => {
    const {
        label, value, options, fieldName, onSelect,
        logEvent, isHalf, isOpen: open, onOpen, maxHeight, labels
    } = props;
    // `labels` maps an option value to the text shown for it; the value itself is what is selected
    const labelOf = (v: string): string => labels?.[v] ?? v;

    const displayValue = value || 'All';
    const displayText = labelOf(displayValue);
    // `options` can be transiently undefined (e.g. filterOptions not loaded yet right after
    // navigating to the page). The list below renders inside a Modal, whose children mount on
    // every render regardless of `visible` — so this must never crash even while closed.
    const safeOptions: string[] = options ?? [];

    const triggerRef = useRef<View>(null);
    const [triggerLayout, setTriggerLayout] = useState({ x: 0, y: 0, width: 0, height: 0 });

    const handleSelect = (item: string) => {
        const newValue = item === 'All' ? undefined : item;

        logEvent({
            message: 'option selected',
            field: fieldName,
            value: item,
            eventSource: 'user'
        });

        onSelect(newValue);
        onOpen(null);
    };

    // Trigger position is measured in window coordinates so the Modal (which renders outside the
    // normal view tree) can place its list directly under the trigger.
    const handleOpen = () => {
        if (open) {
            onOpen(null);
            return;
        }
        triggerRef.current?.measureInWindow((x, y, width, height) => {
            setTriggerLayout({ x, y, width, height });
        });
        onOpen(fieldName);
    };

    return (
        <View style={[styles.fieldContainer, isHalf && styles.fieldContainerHalf]}>
            <Text style={styles.label}>{label}</Text>
            <TouchableOpacity
                ref={triggerRef}
                style={styles.selectTrigger}
                onPress={handleOpen}
            >
                <Text style={styles.selectText}>{displayText}</Text>
                <Text style={styles.dropdownArrow}>{open ? '▲' : '▼'}</Text>
            </TouchableOpacity>
            <Modal
                transparent
                visible={open}
                animationType="none"
                presentationStyle="overFullScreen"
                supportedOrientations={['landscape']}
                onRequestClose={() => onOpen(null)}
            >
                <TouchableWithoutFeedback onPress={() => onOpen(null)} focusable={false} accessible={false}>
                    <View style={styles.modalBackdrop}>
                        <TouchableWithoutFeedback focusable={false} accessible={false}>
                            <ScrollView
                                style={[
                                    styles.dropdownList,
                                    {
                                        top: triggerLayout.y + triggerLayout.height + 2,
                                        left: triggerLayout.x,
                                        width: triggerLayout.width,
                                        maxHeight,
                                    },
                                ]}
                                keyboardShouldPersistTaps="handled"
                            >
                                {['All', ...safeOptions].map((item: string) => (
                                    <TouchableOpacity
                                        key={item}
                                        style={styles.optionItem}
                                        onPress={() => handleSelect(item)}
                                    >
                                        <Text style={[
                                            styles.optionText,
                                            item === displayValue && styles.optionSelected
                                        ]}>
                                            {labelOf(item)}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                        </TouchableWithoutFeedback>
                    </View>
                </TouchableWithoutFeedback>
            </Modal>
        </View>
    );
};

/** Single-select chip row with a leading "All" chip that clears the filter - used by the phone
 *  dialog for the small option sets (Content/Type/Source) in place of FilterSelect's Modal, which
 *  is fragile nested inside the dialog's own full-screen Modal on iOS. `dense` drops ChipSelect's
 *  own vertical margin, since the dialog's column layout budgets each row's height itself. */
const FilterChips = ({ label, value, options, labels, onSelect }: { label: string, value?: string, options?: string[], labels?: Record<string, string>, onSelect: (v: string | undefined) => void }) => {
    // ChipSelect works on display strings: show the label, map the chosen label back to its value
    const labelOf = (v: string): string => labels?.[v] ?? v;
    const valueOf = (text: string): string => (options ?? []).find(o => labelOf(o) === text) ?? text;

    return (
        <ChipSelect
            label={label}
            labelWidth={88}
            dense
            // Matches styles.label (the Title/Dist/Elev/Country labels) - without this override,
            // ChipSelect's own default label size (textSizes.normalText, 16) reads visibly larger
            // than every other label in the same dialog.
            labelTextStyle={styles.label}
            options={['All', ...(options ?? []).map(labelOf)]}
            selected={value ? labelOf(value) : 'All'}
            chipMinHeight={44}
            onValueChange={(v) => onSelect(v === 'All' ? undefined : valueOf(v))}
        />
    );
};

/**
 * Country's own full-screen picker, nested inside the phone filter dialog's own full-screen
 * Dialog - a pattern this app already ships (RouteDetailsView nests DownloadModalView the same
 * way). An in-flow expanding list (the FilterSelect `compact` branch this replaced) can't show
 * enough of a 20+-option list to read as a list inside a ~236pt dialog body; giving Country its
 * own screen means the list is never fighting the rest of the form for space, and content cut off
 * at the fold is a far stronger "more below" cue than a scrollbar ever was. The grid wraps at
 * ~25% per item, so at this dialog's width most country lists fit with no scrolling at all - a
 * longer one scrolls within this dialog's own single scroll region.
 */
const CountryPickerDialog = ({ visible, options, value, onSelect, onClose, logEvent }: {
    visible: boolean, options?: string[], value?: string, onSelect: (v: string | undefined) => void, onClose: () => void, logEvent: (event: any) => void
}) => {
    const buttons: ButtonProps[] = [{ id: 'country-cancel', label: 'Cancel', onClick: onClose }];

    const handleSelect = (item: string, isAll: boolean) => {
        logEvent({
            message: 'option selected',
            field: 'country',
            value: item,
            eventSource: 'user'
        });
        onSelect(isAll ? undefined : item);
    };

    return (
        <Dialog title="Country" variant="full" visible={visible} onOutsideClick={onClose} buttons={buttons}>
            <View style={styles.countryGrid}>
                {['All countries', ...(options ?? [])].map((item) => {
                    const isAll = item === 'All countries';
                    const selected = isAll ? !value : item === value;
                    return (
                        <TouchableOpacity
                            key={item}
                            style={styles.countryGridItem}
                            onPress={() => handleSelect(item, isAll)}
                        >
                            <Text style={[styles.countryGridItemText, selected && styles.countryGridItemTextSelected]} numberOfLines={1}>
                                {item}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>
        </Dialog>
    );
};

export const FilterPanel = (props: FilterPanelProps) => {
    const { filters, visible, compact, onFilterChanged, onToggle, options, resultCount } = props;
    const { height: screenHeight } = useWindowDimensions();
    // Bounds the non-compact dropdown overlay (a Modal) so long option lists (e.g. 20+ countries)
    // scroll within themselves instead of running off-screen.
    const dropdownMaxHeight = screenHeight * 0.4;
    const {
        countries,
        contentTypes,
        routeTypes,
        routeSources,
        routeSourceLabels,
        maxDistance,
        maxElevation
    } = options??{};
    const converter = useUnitConverter();
    const distanceUnit = (isFormattedNumber(maxDistance) ? maxDistance.unit : undefined) ?? converter.getUnit('distance') ?? 'km';
    const elevationUnit = (isFormattedNumber(maxElevation) ? maxElevation.unit : undefined) ?? converter.getUnit('elevation') ?? 'm';

    const [localFilters, setLocalFilters] = useState<SearchFilter|undefined>(undefined);
    const [localTitle, setLocalTitle] = useState('');
    const [openField, setOpenField] = useState<string | null>(null);
    const [countryPickerOpen, setCountryPickerOpen] = useState(false);

    // A ref mirror of localFilters, always current even inside a debounced callback fired well
    // after the render that scheduled it - without it, two fields edited within the same
    // APPLY_DEBOUNCE_MS window could each build their update from a stale snapshot and clobber
    // each other's change.
    const localFiltersRef = useRef<SearchFilter>({});
    const updateLocalFilters = (updated: SearchFilter) => {
        localFiltersRef.current = updated;
        setLocalFilters(updated);
    };

    const titleDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const { logEvent } = useLogging('FilterPanel');

    const closeDropdown = useCallback(() => setOpenField(null), []);

    useEffect(() => {
        if (localFilters)
            return;

        updateLocalFilters(filters??{});
        setLocalTitle(filters?.title ?? '');
    }, [filters, localFilters]);

    useEffect(() => () => {
        if (titleDebounceRef.current) clearTimeout(titleDebounceRef.current);
    }, []);

    if (!localFilters)
        return false;

    const handleToggle = () => {
        logEvent({ message: 'button clicked', button: 'filter-toggle', eventSource: 'user' });
        onToggle();
    };

    const applyFilter = (updated: SearchFilter) => {
        updateLocalFilters(updated);
        onFilterChanged(updated);
    };

    const commitTitle = (title: string) => {
        applyFilter({
            ...localFiltersRef.current,
            title: title === '' ? undefined : title
        });
    };

    const handleTitleChange = (text: string) => {
        setLocalTitle(text);
        if (titleDebounceRef.current) clearTimeout(titleDebounceRef.current);
        titleDebounceRef.current = setTimeout(() => commitTitle(text), APPLY_DEBOUNCE_MS);
    };

    const flushTitle = () => {
        if (titleDebounceRef.current) {
            clearTimeout(titleDebounceRef.current);
            titleDebounceRef.current = null;
        }
        commitTitle(localTitle);
    };

    const clearAll = () => {
        logEvent({ message: 'button clicked', button: 'filter-clear-all', eventSource: 'user' });
        if (titleDebounceRef.current) {
            clearTimeout(titleDebounceRef.current);
            titleDebounceRef.current = null;
        }
        setLocalTitle('');
        applyFilter({});
    };

    const updateMinMax = (key: 'distance' | 'elevation', type: 'min' | 'max', val: number | undefined) => {
        const defaultUnit = key === 'distance'
            ? distanceUnit
            : elevationUnit;
        const current = localFiltersRef.current[key] || {};

        const unit = typeof current[type]==='number' ? defaultUnit : current[type]?.unit || defaultUnit;
        const updated = {
            ...current,
            [type]: val !== undefined ? { value: val, unit } : undefined
        };

        applyFilter({
            ...localFiltersRef.current,
            [key]: (updated.min || updated.max) ? updated : undefined
        });
    };

    const filterPills = getFilterPills(localFilters, routeSourceLabels);
    const activeFilterCount = filterPills.length;

    const toggleRow = (
        <TouchableOpacity style={styles.toggleRow} onPress={handleToggle} activeOpacity={0.8}>
            <View style={styles.toggleLeft}>
                <Icon
                    name={!compact && visible ? 'chevron-up' : 'funnel'}
                    size={20}
                    color={colors.text}
                />
                {compact && activeFilterCount > 0 && (
                    <View style={styles.badge}>
                        <Text style={styles.badgeText}>{activeFilterCount}</Text>
                    </View>
                )}
            </View>
            <View style={styles.pillsRow}>
                {filterPills.map((pill, i) => (
                    <View key={i} style={styles.pill}>
                        <Text style={styles.pillText}>{pill}</Text>
                    </View>
                ))}
            </View>
        </TouchableOpacity>
    );

    if (compact) {
        const routeCount = resultCount ?? 0;
        const buttons: ButtonProps[] = [
            { id: 'filter-clear-all', label: 'Clear all', onClick: clearAll },
            { id: 'filter-show', label: `Show ${routeCount} route${routeCount === 1 ? '' : 's'}`, primary: true, onClick: handleToggle },
        ];

        return (
            <View style={styles.container}>
                {toggleRow}
                <Dialog
                    title="Filters"
                    variant="full"
                    visible={visible}
                    onOutsideClick={handleToggle}
                    buttons={buttons}
                >
                    <View style={styles.dialogBody}>
                        <View style={styles.dialogColumnLeft}>
                            <View style={styles.inlineFieldRow}>
                                <Text style={[styles.label, styles.inlineLabel]} numberOfLines={1}>Title</Text>
                                <TextInput
                                    disableFullscreenUI={editTextInPlace()}
                                    style={[styles.input, styles.inputFlex, styles.inputLarge]}
                                    value={localTitle}
                                    onChangeText={handleTitleChange}
                                    onBlur={flushTitle}
                                    onSubmitEditing={flushTitle}
                                    placeholder="Search title..."
                                    placeholderTextColor={colors.disabled}
                                />
                            </View>

                            <View style={styles.inlineFieldRow}>
                                <Text style={[styles.label, styles.inlineLabel]} numberOfLines={1}>
                                    Dist ({distanceUnit})
                                </Text>
                                <View style={[styles.minMaxRow, styles.inputFlex]}>
                                    <FilterInput
                                        large max={isFormattedNumber(maxDistance) ? maxDistance.value : maxDistance} fieldName="distance_min"
                                        value={isFormattedNumber(localFilters?.distance?.min) ? localFilters.distance!.min!.value : localFilters?.distance?.min} logEvent={logEvent}
                                        onValueChange={(v: any) => updateMinMax('distance', 'min', v)}
                                    />
                                    <Text style={styles.separator}>-</Text>
                                    <FilterInput
                                        large max={isFormattedNumber(maxDistance) ? maxDistance.value : maxDistance} fieldName="distance_max"
                                        value={isFormattedNumber(localFilters?.distance?.max) ? localFilters.distance!.max!.value : localFilters?.distance?.max} logEvent={logEvent}
                                        onValueChange={(v: any) => updateMinMax('distance', 'max', v)}
                                    />
                                </View>
                            </View>

                            <View style={styles.inlineFieldRow}>
                                <Text style={[styles.label, styles.inlineLabel]} numberOfLines={1}>
                                    Elev ({elevationUnit})
                                </Text>
                                <View style={[styles.minMaxRow, styles.inputFlex]}>
                                    <FilterInput
                                        large max={isFormattedNumber(maxElevation) ? maxElevation.value : maxElevation} fieldName="elevation_min"
                                        value={isFormattedNumber(localFilters?.elevation?.min) ? localFilters.elevation!.min!.value : localFilters?.elevation?.min} logEvent={logEvent}
                                        onValueChange={(v: any) => updateMinMax('elevation', 'min', v)}
                                    />
                                    <Text style={styles.separator}>-</Text>
                                    <FilterInput
                                        large max={isFormattedNumber(maxElevation) ? maxElevation.value : maxElevation} fieldName="elevation_max"
                                        value={isFormattedNumber(localFilters?.elevation?.max) ? localFilters.elevation!.max!.value : localFilters?.elevation?.max} logEvent={logEvent}
                                        onValueChange={(v: any) => updateMinMax('elevation', 'max', v)}
                                    />
                                </View>
                            </View>
                        </View>

                        <View style={styles.dialogColumnRight}>
                            <FilterChips label="Content" value={localFilters.contentType} options={contentTypes} onSelect={(v) => applyFilter({ ...localFiltersRef.current, contentType: v })} />
                            <FilterChips label="Type" value={localFilters.routeType} options={routeTypes} onSelect={(v) => applyFilter({ ...localFiltersRef.current, routeType: v })} />
                            <FilterChips label="Source" value={localFilters.routeSource} options={routeSources} labels={routeSourceLabels} onSelect={(v) => applyFilter({ ...localFiltersRef.current, routeSource: v })} />

                            <View style={styles.inlineFieldRow}>
                                <Text style={[styles.label, styles.inlineLabel]} numberOfLines={1}>Country</Text>
                                <TouchableOpacity
                                    style={[styles.selectTriggerCompactInline, styles.inputFlex]}
                                    onPress={() => setCountryPickerOpen(true)}
                                    testID="country-select-trigger"
                                >
                                    <Text style={styles.selectText}>{localFilters.country || 'All'}</Text>
                                    <Text style={styles.dropdownArrow}>▼</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                    {/* inside the dialog: iOS doesn't show a second Modal beside an open one */}
                    <CountryPickerDialog
                        visible={countryPickerOpen}
                        options={countries}
                        value={localFilters.country}
                        logEvent={logEvent}
                        onClose={() => setCountryPickerOpen(false)}
                        onSelect={(v) => {
                            applyFilter({ ...localFiltersRef.current, country: v });
                            setCountryPickerOpen(false);
                        }}
                    />
                </Dialog>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {toggleRow}

            {visible && (
                <View style={[styles.panel, styles.gridTwoColumn]}>
                    <View style={styles.fullWidth}>
                        <Text style={styles.label}>Title</Text>
                        <TextInput
                            disableFullscreenUI={editTextInPlace()}
                            style={styles.input}
                            value={localTitle}
                            onChangeText={setLocalTitle}
                            onFocus={closeDropdown}
                            onBlur={flushTitle}
                            placeholder="Search title..."
                            placeholderTextColor={colors.disabled}
                        />
                    </View>

                    <View style={styles.fullWidth}>
                        <View style={styles.row}>
                            <View style={styles.minMaxGroup}>
                                <Text style={styles.groupLabel}>Dist ({distanceUnit})</Text>
                                <View style={styles.minMaxRow}>
                                    <FilterInput
                                        max={isFormattedNumber(maxDistance) ? maxDistance.value : maxDistance} fieldName="distance_min"
                                        value={isFormattedNumber(localFilters?.distance?.min) ? localFilters.distance!.min!.value : localFilters?.distance?.min} logEvent={logEvent}
                                        onValueChange={(v: any) => updateMinMax('distance', 'min', v)}
                                        onFocus={closeDropdown}
                                    />
                                    <Text style={styles.separator}>-</Text>
                                    <FilterInput
                                        max={isFormattedNumber(maxDistance) ? maxDistance.value : maxDistance} fieldName="distance_max"
                                        value={isFormattedNumber(localFilters?.distance?.max) ? localFilters.distance!.max!.value : localFilters?.distance?.max} logEvent={logEvent}
                                        onValueChange={(v: any) => updateMinMax('distance', 'max', v)}
                                        onFocus={closeDropdown}
                                    />
                                </View>
                            </View>
                            <View style={styles.minMaxGroup}>
                                <Text style={styles.groupLabel}>Elev ({elevationUnit})</Text>
                                <View style={styles.minMaxRow}>
                                    <FilterInput
                                        max={isFormattedNumber(maxElevation) ? maxElevation.value : maxElevation} fieldName="elevation_min"
                                        value={isFormattedNumber(localFilters?.elevation?.min) ? localFilters.elevation!.min!.value : localFilters?.elevation?.min} logEvent={logEvent}
                                        onValueChange={(v: any) => updateMinMax('elevation', 'min', v)}
                                        onFocus={closeDropdown}
                                    />
                                    <Text style={styles.separator}>-</Text>
                                    <FilterInput
                                        max={isFormattedNumber(maxElevation) ? maxElevation.value : maxElevation} fieldName="elevation_max"
                                        value={isFormattedNumber(localFilters?.elevation?.max) ? localFilters.elevation!.max!.value : localFilters?.elevation?.max} logEvent={logEvent}
                                        onValueChange={(v: any) => updateMinMax('elevation', 'max', v)}
                                        onFocus={closeDropdown}
                                    />
                                </View>
                            </View>
                        </View>
                    </View>

                    <View style={styles.twoColumnGrid}>
                        <FilterSelect
                            label="Country" value={localFilters.country} options={countries}
                            fieldName="country" logEvent={logEvent} isHalf
                            isOpen={openField === 'country'} onOpen={setOpenField} maxHeight={dropdownMaxHeight}
                            onSelect={(v: any) => applyFilter({ ...localFiltersRef.current, country: v })}
                        />
                        <FilterSelect
                            label="Content" value={localFilters.contentType} options={contentTypes}
                            fieldName="contentType" logEvent={logEvent} isHalf
                            isOpen={openField === 'contentType'} onOpen={setOpenField} maxHeight={dropdownMaxHeight}
                            onSelect={(v: any) => applyFilter({ ...localFiltersRef.current, contentType: v })}
                        />
                        <FilterSelect
                            label="Type" value={localFilters.routeType} options={routeTypes}
                            fieldName="routeType" logEvent={logEvent} isHalf
                            isOpen={openField === 'routeType'} onOpen={setOpenField} maxHeight={dropdownMaxHeight}
                            onSelect={(v: any) => applyFilter({ ...localFiltersRef.current, routeType: v })}
                        />
                        <FilterSelect
                            label="Source" value={localFilters.routeSource} options={routeSources} labels={routeSourceLabels}
                            fieldName="routeSource" logEvent={logEvent} isHalf
                            isOpen={openField === 'routeSource'} onOpen={setOpenField} maxHeight={dropdownMaxHeight}
                            onSelect={(v: any) => applyFilter({ ...localFiltersRef.current, routeSource: v })}
                        />
                    </View>
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        // in line with the page's header and the rows below
        marginHorizontal: 12,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        borderRadius: 8,
        overflow: 'visible',
    },
    toggleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 10,
        borderRadius: 8,
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
    },
    toggleLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    badge: {
        position: 'absolute',
        top: -6,
        right: -8,
        minWidth: 16,
        height: 16,
        borderRadius: 8,
        paddingHorizontal: 3,
        backgroundColor: colors.buttonPrimary,
        justifyContent: 'center',
        alignItems: 'center',
    },
    badgeText: {
        color: '#FFF',
        fontSize: 10,
        fontWeight: 'bold',
    },
    pillsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 4,
        flex: 1,
        justifyContent: 'flex-end',
    },
    pill: {
        backgroundColor: colors.buttonPrimary,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 10,
    },
    pillText: {
        color: '#FFF',
        fontSize: 10,
        fontWeight: 'bold',
    },
    panel: { padding: 8 },
    gridTwoColumn: { flexDirection: 'row', flexWrap: 'wrap' },
    fullWidth: { width: '100%', marginBottom: 8 },
    twoColumnGrid: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
    fieldContainer: { marginBottom: 8, width: '100%' },
    fieldContainerHalf: { width: '48%' },
    label: { color: colors.text, fontSize: 12, marginBottom: 2, opacity: 0.8 },
    input: {
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
        borderWidth: 1,
        borderColor: '#555',
        borderRadius: 4,
        color: '#FFF',
        paddingHorizontal: 8,
        minHeight: 36,
        paddingVertical: 0, // a larger system font would be cut off
        fontSize: 14,
    },
    // Used only inside the phone filter dialog - 44pt minimum touch target, per the UX
    // consultation: compact mode's old 28px inputs had no reason to stay shrunk once the panel
    // became a full-screen dialog with room to spare.
    inputLarge: { minHeight: 44, fontSize: 16, paddingHorizontal: 10 },
    inputError: { borderColor: colors.error },
    row: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
    minMaxGroup: { width: '49%' },
    groupLabel: { color: colors.text, fontSize: 11, marginBottom: 2, opacity: 0.7 },
    minMaxRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    flexInputWrapper: { flex: 1 },
    inputFlex: { flex: 1 },
    separator: { color: colors.disabled, fontSize: 12 },
    selectTrigger: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        borderWidth: 1,
        borderColor: '#555',
        borderRadius: 4,
        paddingHorizontal: 8,
        minHeight: 36,
    },
    // Used only by the phone dialog's Country field (the sole remaining caller of FilterSelect's
    // `compact` inline-list branch) - sized for the 44pt touch-target minimum, per the UX
    // consultation.
    selectTriggerCompactInline: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        borderWidth: 1,
        borderColor: '#555',
        borderRadius: 4,
        paddingHorizontal: 10,
        minHeight: 44,
        // A small gutter on the trailing edge - without it the trigger (flex:1 within its row)
        // stretches flush to the dialog's own content edge, with no breathing room at all.
        marginRight: 8,
    },
    selectText: { color: '#FFF', fontSize: 13 },
    dropdownArrow: { color: colors.disabled, fontSize: 10 },
    // Fills the Modal's own window; position/size of the actual list below
    // is set inline per-instance from the trigger's measured window coords.
    modalBackdrop: { flex: 1 },
    dropdownList: {
        position: 'absolute',
        backgroundColor: '#333',
        borderRadius: 4,
        borderWidth: 1,
        borderColor: '#555',
    },
    optionItem: { paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: '#444' },
    optionText: { color: '#FFF', fontSize: 14, textAlign: 'center' },
    optionSelected: { color: colors.buttonPrimary, fontWeight: 'bold' },
    // Country picker dialog: a grid rather than a single column, so most country lists fit this
    // dialog's own width without scrolling at all (~4 columns at this dialog's typical width).
    countryGrid: { width: '100%', flexDirection: 'row', flexWrap: 'wrap' },
    countryGridItem: {
        width: '25%',
        minHeight: 44,
        justifyContent: 'center',
        paddingHorizontal: 8,
        paddingVertical: 8,
    },
    countryGridItemText: { color: '#FFF', fontSize: 15 },
    countryGridItemTextSelected: { color: colors.buttonPrimary, fontWeight: 'bold' },
    // Phone filter dialog layout: two columns (left = typed criteria, right = tap-to-pick
    // categories) rather than four full-width stacked rows - a real-device UX consult found the
    // stacked layout needed ~55pt more height than a "Pro-Max"-class phone's ~390pt landscape
    // dialog body actually has (measured, not estimated), even though a headless browser check at
    // the same nominal viewport showed it fitting. Splitting into columns turns the dialog's
    // surplus width into the vertical headroom the layout needs, with room to spare.
    dialogBody: { flexDirection: 'row', gap: 16 },
    dialogColumnLeft: { flexBasis: '46%', flexGrow: 1, gap: 8 },
    dialogColumnRight: { flexBasis: '54%', flexGrow: 1, gap: 8 },
    // Label-left-of-field row, matching the app's existing EditText/EditNumber/GroupPicker
    // convention - used by the dialog's Title/Dist/Elev/Country rows. `minHeight` keeps every row
    // a uniform 44pt touch target even though the field inside it may be visually lighter.
    inlineFieldRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 },
    // Widest dialog label ("Dist (km)") measures ~70pt including its unit suffix; 88 leaves margin
    // without wasting width the two-column layout needs for the fields themselves.
    inlineLabel: { width: 88 },
});
