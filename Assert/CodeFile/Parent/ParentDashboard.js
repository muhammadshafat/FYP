import React, { useEffect, useRef, useState } from 'react';

import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    StatusBar,
    Animated,
    ActivityIndicator,
    Alert,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import { Dropdown } from 'react-native-element-dropdown';

import { getParentChildren } from '../../services/api';


// ======================================================
// BOTTOM TABS
// ======================================================

const TAB_ITEMS = [
    {
        key: 'home',
        label: 'HOME',
        icon: '⌂',
    },
    {
        key: 'diary',
        label: 'DIARY',
        icon: '📓',
    },
    {
        key: 'tutor',
        label: 'TUTOR',
        icon: '🎓',
    },
    {
        key: 'complaints',
        label: 'COMPLAINTS',
        icon: '⚠',
    },
    {
        key: 'profile',
        label: 'PROFILE',
        icon: '👤',
    },
];


// ======================================================
// MAIN SCREEN
// ======================================================

const ParentDashboard = ({ navigation, route }) => {

    // ==================================================
    // ACTIVE TAB
    // ==================================================

    const [activeTab, setActiveTab] = useState('home');


    // ==================================================
    // PARENT DATA
    // ==================================================

    const parent = route?.params?.parent;

    const pid = parent?.pid;

    const pname =
        parent?.pname ||
        parent?.name ||
        parent?.parentName ||
        'User';


    // ==================================================
    // CHILDREN
    // ==================================================

    const [children, setChildren] = useState([]);

    const [selectedChild, setSelectedChild] =
        useState(null);

    const [loadingChildren, setLoadingChildren] =
        useState(true);


    // ==================================================
    // ANIMATION
    // ==================================================

    const headerAnim =
        useRef(new Animated.Value(0)).current;

    const cardAnim =
        useRef(new Animated.Value(0)).current;


    // ==================================================
    // INITIAL LOAD
    // ==================================================

    useEffect(() => {

        loadChildren();

        Animated.stagger(120, [

            Animated.spring(
                headerAnim,
                {
                    toValue: 1,
                    useNativeDriver: true,
                }
            ),

            Animated.spring(
                cardAnim,
                {
                    toValue: 1,
                    useNativeDriver: true,
                }
            ),

        ]).start();

    }, []);


    // ==================================================
    // GET CHILDREN
    // ==================================================

    const loadChildren = async () => {

        if (!pid) {

            console.log(
                'Parent ID not found'
            );

            setLoadingChildren(false);

            return;
        }


        try {

            setLoadingChildren(true);


            const res =
                await getParentChildren(pid);


            const data =
                res?.data || [];


            console.log(
                'Parent Children:',
                data
            );


            const formatted =
                data.map(item => ({

                    // Dropdown text
                    label:
                        `${item.sname} (${item.cname})`,

                    // Dropdown value
                    value:
                        item.sid,

                    // Complete child object
                    data:
                        item,

                }));


            setChildren(formatted);


        } catch (err) {

            console.log(
                'Get Children Error:',
                err?.response?.data ||
                err?.message
            );


            Alert.alert(
                'Error',
                'Unable to load children.'
            );


        } finally {

            setLoadingChildren(false);

        }
    };


    // ==================================================
    // SELECT CHILD
    // ==================================================

    const handleChildChange = (item) => {

        console.log(
            'Selected Child:',
            item
        );


        console.log(
            'Selected Child Data:',
            item?.data
        );


        setSelectedChild(item);
    };


    // ==================================================
    // CHECK CHILD
    // ==================================================

    const checkChild = () => {

        if (!selectedChild) {

            Alert.alert(
                'Select Child',
                'Please select a child first.'
            );

            return false;
        }

        return true;
    };


    // ==================================================
    // OPEN DIARY
    // ==================================================

    const openDiary = () => {

        if (!checkChild()) {
            return;
        }


        console.log(
            'Opening diary:',
            selectedChild.data
        );


        navigation.navigate(
            'studentdiary',
            {
                child:
                    selectedChild.data,
            }
        );
    };


    // ==================================================
    // OPEN COMPLAINT STATUS
    // ==================================================

    const openComplaintStatus = () => {

        if (!checkChild()) {
            return;
        }


        console.log(
            'Opening complaints:',
            selectedChild.data
        );


        navigation.navigate(
            'Viewcomplaint'
        );
    };


    // ==================================================
    // NEW COMPLAINT
    // ==================================================

    const openNewComplaint = () => {

        if (!checkChild()) {
            return;
        }


        console.log(
            'New complaint for:',
            selectedChild.data
        );


        navigation.navigate(
            'entercomplaint',
            {
                child:
                    selectedChild.data,
            }
        );
    };

    // ==================================================
    // SELECT TUTOR
    // ==================================================

    const openSelectTutor = () => {
        navigation.navigate('SelectTutor', {
            parent: parent,
            child: selectedChild?.data,
        });
    };


    // ==================================================
    // BOTTOM TAB
    // ==================================================

    const handleBottomTab = (tab) => {

        setActiveTab(tab.key);


        // HOME
        if (tab.key === 'home') {
            return;
        }


        // DIARY
        if (tab.key === 'diary') {

            openDiary();

            return;
        }


        // TUTOR
        if (tab.key === 'tutor') {

            openSelectTutor();

            return;
        }


        // COMPLAINTS
        if (tab.key === 'complaints') {

            openComplaintStatus();

            return;
        }


        // PROFILE
        if (tab.key === 'profile') {

            navigation.navigate(
                'Profile',
                {
                    parent:
                        parent,
                }
            );

            return;
        }
    };


    // ==================================================
    // LOGOUT
    // ==================================================

    const handleLogout = () => {

        navigation.reset({

            index: 0,

            routes: [
                {
                    name: 'Login',
                },
            ],

        });
    };


    // ==================================================
    // UI
    // ==================================================

    return (

        <SafeAreaView
            style={styles.container}
        >

            <StatusBar
                barStyle="dark-content"
                backgroundColor="#F2F4F8"
            />


            {/* ==========================================
                HEADER
            ========================================== */}

            <Animated.View
                style={[
                    styles.header,
                    {
                        opacity:
                            headerAnim,
                    },
                ]}
            >

                {/* HEADER LEFT */}

                <View
                    style={
                        styles.headerLeft
                    }
                >

                    <View
                        style={
                            styles.avatar
                        }
                    >

                        <Text
                            style={{
                                fontSize: 20,
                            }}
                        >
                            👤
                        </Text>

                    </View>


                    <View>

                        <Text
                            style={
                                styles.headerLabel
                            }
                        >
                            DASHBOARD
                        </Text>


                        <Text
                            style={
                                styles.headerName
                            }
                        >
                            Welcome, {pname}
                        </Text>

                    </View>

                </View>


                {/* LOGOUT */}

                <TouchableOpacity
                    style={
                        styles.logoutButton
                    }
                    onPress={
                        handleLogout
                    }
                    activeOpacity={0.7}
                >

                    <Text
                        style={
                            styles.logoutText
                        }
                    >
                        Logout
                    </Text>

                </TouchableOpacity>

            </Animated.View>


            {/* ==========================================
                CHILD DROPDOWN
            ========================================== */}

            <View
                style={
                    styles.dropdownCard
                }
            >

                <Text
                    style={
                        styles.dropdownLabel
                    }
                >
                    Select Child
                </Text>


                {loadingChildren ? (

                    <ActivityIndicator
                        size="small"
                        color="#2979FF"
                    />

                ) : (

                    <Dropdown

                        style={
                            styles.dropdown
                        }

                        data={
                            children
                        }

                        labelField="label"

                        valueField="value"

                        placeholder="Choose your child"

                        value={
                            selectedChild?.value ||
                            null
                        }

                        onChange={
                            handleChildChange
                        }

                    />

                )}

            </View>


            {/* ==========================================
                CONTENT
            ========================================== */}

            <Animated.View
                style={[
                    styles.content,
                    {
                        opacity:
                            cardAnim,
                    },
                ]}
            >

                {/* ======================================
                    DIARY CARD
                ====================================== */}

                <View
                    style={
                        styles.card
                    }
                >

                    <Text
                        style={
                            styles.cardTitle
                        }
                    >
                        📖 View Diary
                    </Text>


                    <TouchableOpacity
                        style={
                            styles.primaryBtn
                        }
                        onPress={
                            openDiary
                        }
                        activeOpacity={0.7}
                    >

                        <Text
                            style={
                                styles.btnText
                            }
                        >
                            Open Digital Diary
                        </Text>

                    </TouchableOpacity>

                </View>


                {/* ======================================
                    COMPLAINT CARD
                ====================================== */}

                <View
                    style={
                        styles.card
                    }
                >

                    <Text
                        style={
                            styles.cardTitle
                        }
                    >
                        ⚠ Complaints
                    </Text>


                    <View
                        style={
                            styles.complaintButtons
                        }
                    >

                        {/* VIEW STATUS */}

                        <TouchableOpacity
                            style={
                                styles.outlineBtn
                            }
                            onPress={
                                openComplaintStatus
                            }
                            activeOpacity={0.7}
                        >

                            <Text
                                style={
                                    styles.outlineText
                                }
                            >
                                View Status
                            </Text>

                        </TouchableOpacity>


                        {/* NEW REPORT */}

                        <TouchableOpacity
                            style={
                                styles.primaryBtnSmall
                            }
                            onPress={
                                openNewComplaint
                            }
                            activeOpacity={0.7}
                        >

                            <Text
                                style={
                                    styles.btnText
                                }
                            >
                                New Report
                            </Text>

                        </TouchableOpacity>

                    </View>

                </View>


                {/* ======================================
                    TUTOR CARD
                ====================================== */}

                <View
                    style={
                        styles.card
                    }
                >

                    <Text
                        style={
                            styles.cardTitle
                        }
                    >
                        🎓 Select Tutor
                    </Text>


                    <TouchableOpacity
                        style={
                            styles.primaryBtn
                        }
                        onPress={
                            openSelectTutor
                        }
                        activeOpacity={0.7}
                    >

                        <Text
                            style={
                                styles.btnText
                            }
                        >
                            Select Tutor
                        </Text>

                    </TouchableOpacity>


                    <TouchableOpacity
                        style={[
                            styles.outlineBtn,
                            {
                                marginTop: 10,
                                width: '100%',
                                alignItems: 'center',
                            },
                        ]}
                        onPress={() => {
                            navigation.navigate('SelectTutor', {
                                parent: parent,
                                child: selectedChild?.data,
                                initialTab: 'sent',
                            });
                        }}
                        activeOpacity={0.7}
                    >

                        <Text
                            style={
                                styles.outlineText
                            }
                        >
                            View Sent Requests
                        </Text>

                    </TouchableOpacity>

                </View>

            </Animated.View>


            {/* ==========================================
                BOTTOM NAVIGATION
            ========================================== */}

            <View
                style={
                    styles.bottomNav
                }
            >

                {TAB_ITEMS.map(tab => {

                    const isActive =
                        activeTab ===
                        tab.key;


                    return (

                        <TouchableOpacity
                            key={
                                tab.key
                            }
                            style={
                                styles.tabItem
                            }
                            onPress={() =>
                                handleBottomTab(
                                    tab
                                )
                            }
                            activeOpacity={0.7}
                        >

                            <Text
                                style={[
                                    styles.tabIcon,

                                    isActive &&
                                        styles.active,
                                ]}
                            >
                                {tab.icon}
                            </Text>


                            <Text
                                style={[
                                    styles.tabText,

                                    isActive &&
                                        styles.active,
                                ]}
                            >
                                {tab.label}
                            </Text>

                        </TouchableOpacity>

                    );

                })}

            </View>

        </SafeAreaView>
    );
};


export default ParentDashboard;


// ======================================================
// STYLES
// ======================================================

const styles = StyleSheet.create({

    container: {
        flex: 1,
        backgroundColor: '#F2F4F8',
    },


    // ==============================================
    // HEADER
    // ==============================================

    header: {
        paddingHorizontal: 20,
        paddingVertical: 16,

        flexDirection: 'row',

        alignItems: 'center',

        justifyContent:
            'space-between',
    },

    headerLeft: {
        flexDirection: 'row',

        alignItems: 'center',
    },

    avatar: {
        width: 45,
        height: 45,

        borderRadius: 25,

        backgroundColor: '#FDE68A',

        justifyContent: 'center',
        alignItems: 'center',

        marginRight: 10,
    },

    headerLabel: {
        fontSize: 10,

        color: '#2979FF',

        fontWeight: 'bold',
    },

    headerName: {
        fontSize: 18,

        fontWeight: 'bold',

        color: '#111827',
    },


    // ==============================================
    // LOGOUT
    // ==============================================

    logoutButton: {
        width: 80,
        height: 40,

        borderRadius: 20,

        backgroundColor: '#FEE2E2',

        justifyContent: 'center',
        alignItems: 'center',

        elevation: 3,
    },

    logoutText: {
        color: '#DC2626',

        fontSize: 14,

        fontWeight: 'bold',
    },


    // ==============================================
    // DROPDOWN
    // ==============================================

    dropdownCard: {
        backgroundColor: '#fff',

        marginHorizontal: 16,

        padding: 14,

        borderRadius: 14,

        elevation: 3,
    },

    dropdownLabel: {
        fontSize: 12,

        color: '#6B7280',

        marginBottom: 6,

        fontWeight: '600',
    },

    dropdown: {
        height: 45,

        borderWidth: 1,

        borderColor: '#E5E7EB',

        borderRadius: 10,

        paddingHorizontal: 10,
    },


    // ==============================================
    // CONTENT
    // ==============================================

    content: {
        flex: 1,

        padding: 16,

        gap: 15,
    },


    // ==============================================
    // CARD
    // ==============================================

    card: {
        backgroundColor: '#fff',

        padding: 20,

        borderRadius: 16,

        elevation: 3,
    },

    cardTitle: {
        fontSize: 16,

        fontWeight: 'bold',

        color: '#111827',
    },


    // ==============================================
    // BUTTONS
    // ==============================================

    primaryBtn: {
        backgroundColor: '#2979FF',

        padding: 12,

        borderRadius: 25,

        alignItems: 'center',

        marginTop: 10,
    },

    primaryBtnSmall: {
        backgroundColor: '#2979FF',

        paddingVertical: 12,

        paddingHorizontal: 18,

        borderRadius: 25,

        alignItems: 'center',

        marginLeft: 5,
    },

    btnText: {
        color: '#fff',

        fontWeight: 'bold',
    },

    outlineBtn: {
        borderWidth: 1,

        borderColor: '#ccc',

        paddingVertical: 12,

        paddingHorizontal: 18,

        borderRadius: 25,

        flex: 1,

        alignItems: 'center',

        marginRight: 5,
    },

    outlineText: {
        color: '#374151',

        fontWeight: '600',
    },

    complaintButtons: {
        flexDirection: 'row',

        marginTop: 10,
    },


    // ==============================================
    // BOTTOM NAV
    // ==============================================

    bottomNav: {
        flexDirection: 'row',

        backgroundColor: '#fff',

        paddingVertical: 10,

        borderTopWidth: 1,

        borderTopColor: '#E5E7EB',
    },

    tabItem: {
        flex: 1,

        alignItems: 'center',

        justifyContent: 'center',

        gap: 3,
    },

    tabIcon: {
        fontSize: 18,

        color: '#888',
    },

    tabText: {
        fontSize: 10,

        color: '#888',
    },

    active: {
        color: '#2979FF',

        fontWeight: 'bold',
    },

});