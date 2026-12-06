import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {Pressable} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import {useSelector} from 'react-redux';
import {Caption, Colors} from '../../components';
import {
    makeTagKey,
    parseTagKey,
    pickSuggestionKeys,
    resolveTagEntry
} from './tagUtils';
import {runWhenIdle} from '../../../utils/deferWork';

const TagSuggestions = ({
    images,
    currentIndex,
    currentTags,
    entriesByCloId,
    typeEntriesByKey,
    onAddTag
}) => {
    const [rankedKeys, setRankedKeys] = useState([]);
    // Same source as the QuickTags row above, so the two rows never overlap.
    const quickTagPresets = useSelector(state => state.quickTags.presets);

    useEffect(() => {
        let cancelled = false;
        const task = runWhenIdle(() => {
            const frequency = {};

            for (let i = 0; i < images.length; i++) {
                if (i === currentIndex) continue;
                const image = images[i];
                if (!image) continue;
                const tags = image.tags || [];
                for (const tag of tags) {
                    if (!tag) continue;
                    const key = makeTagKey(tag.cloId, tag.typeId);
                    frequency[key] = (frequency[key] || 0) + 1;
                }
            }

            const nextRankedKeys = Object.entries(frequency)
                .sort((a, b) => b[1] - a[1])
                .map(([key]) => key);

            if (!cancelled) {
                setRankedKeys(nextRankedKeys);
            }
        });

        return () => {
            cancelled = true;
            task.cancel();
        };
    }, [images, currentIndex]);

    const suggestions = useMemo(() => {
        return pickSuggestionKeys({rankedKeys, currentTags, quickTagPresets})
            .map(key => {
                const [cloId, typeId] = parseTagKey(key);
                const entry = resolveTagEntry(
                    cloId,
                    typeId,
                    entriesByCloId,
                    typeEntriesByKey
                );
                return {cloId, typeId, entry};
            })
            .filter(s => s.entry);
    }, [currentTags, entriesByCloId, quickTagPresets, rankedKeys, typeEntriesByKey]);

    const handleAdd = useCallback(
        (cloId, typeId) => {
            if (__DEV__) console.log('[Suggestions] chip pressed cloId:', cloId, 'typeId:', typeId);
            onAddTag(cloId, typeId);
        },
        [onAddTag]
    );

    if (suggestions.length === 0) {
        return null;
    }

    return (
        <View style={styles.container}>
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled">
                {suggestions.map(({cloId, typeId, entry}) => (
                    <Pressable
                        key={makeTagKey(cloId, typeId)}
                        style={({pressed}) => [
                            styles.chip,
                            pressed && styles.chipPressed
                        ]}
                        onPress={() => handleAdd(cloId, typeId)}>
                        <Icon name="add" size={14} color={Colors.accent} />
                        <Caption
                            color="white"
                            family="medium"
                            style={styles.chipText}>
                            {entry.displayName}
                        </Caption>
                    </Pressable>
                ))}
            </ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        paddingHorizontal: 16,
        paddingBottom: 6
    },
    labelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginBottom: 6
    },
    label: {
        fontSize: 11
    },
    scrollContent: {
        gap: 6
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 100,
        borderWidth: 1,
        borderColor: Colors.accent,
        gap: 4
    },
    chipPressed: {
        backgroundColor: 'rgba(39, 174, 96, 0.2)'
    },
    chipText: {
        fontSize: 12
    }
});

export default React.memo(TagSuggestions);
