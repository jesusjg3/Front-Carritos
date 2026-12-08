import { useState, useEffect } from "react";
import { View, StyleSheet, ScrollView, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, Text, Avatar, Divider, Switch, List, useTheme, Button } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppContext } from "../../../shared/contexts/AppContext";
import ReasonModal from "../../../shared/components/ReasonModal";
import { API_ROUTES } from "../../../Config/Routes";
import { authorizedFetch, getApiErrorMessage } from "../../../core/services/authorizedFetch";
import { CONNECTION_ERROR_MESSAGE } from "../../../core/constants/http";
import { submitComplaint } from "../services/complaintApiService";
import { SHADOWS, BORDER_RADIUS } from "../../../core/constants/theme";
import { isUserDriver } from "../../../core/utils/normalization";
import { getUserInitials } from "../../../core/utils/stringUtils";
import AppModal from "../../../shared/components/AppModal";
import { useDriverDisconnectContext } from "../contexts/DriverDisconnectContext";

const COMPLAINT_SUBJECT = "Queja General";
const COMPLAINT_FALLBACK_ERROR = "No se pudo enviar la queja.";
const COMPLAINT_SENT_MESSAGE = "Tu queja ha sido registrada con éxito.";

export default function PerfilScreen() {
    const { user, token, showAlert, isDarkTheme, toggleTheme, logout, setTabsLocked, setTabsLockCloseHandler } = useAppContext();
    const {
        disconnectModalVisible,
        setDisconnectModalVisible,
        isWaitingDisconnect,
        handleRequestDisconnect,
    } = useDriverDisconnectContext();
    const theme = useTheme();
    const [showLogoutDialog, setShowLogoutDialog] = useState(false);
    const [complaintModalVisible, setComplaintModalVisible] = useState(false);
    const [isSendingComplaint, setIsSendingComplaint] = useState(false);
    const [ratings, setRatings] = useState([]);

    useEffect(() => {
        const modalOpen = showLogoutDialog || disconnectModalVisible || complaintModalVisible || isSendingComplaint;
        setTabsLocked(modalOpen);
        if (modalOpen) {
            setTabsLockCloseHandler(() => {
                setShowLogoutDialog(false);
                setDisconnectModalVisible(false);
                setComplaintModalVisible(false);
                setIsSendingComplaint(false);
            });
        } else {
            setTabsLockCloseHandler(null);
        }
        return () => {
            setTabsLocked(false);
            setTabsLockCloseHandler(null);
        };
    }, [showLogoutDialog, disconnectModalVisible, complaintModalVisible, isSendingComplaint, setTabsLocked, setTabsLockCloseHandler]);

    useEffect(() => {
        let cancelled = false;

        const fetchRatings = async () => {
            if (!token) return;
            try {
                const response = await authorizedFetch(API_ROUTES.RATINGS);
                if (!response.ok) {
                    console.error("No se pudo cargar el resumen de calificaciones, HTTP", response.status);
                    return;
                }
                const data = await response.json();
                const pageItems = Array.isArray(data) ? data : (data.data || []);
                if (!cancelled) setRatings(pageItems);
            } catch (error) {
                console.error("No se pudo cargar el resumen de calificaciones:", error);
            }
        };

        fetchRatings();
        return () => { cancelled = true; };
    }, [token]);

    const ratingCount = ratings.length;
    const ratingAverage = ratingCount
        ? ratings.reduce((sum, item) => sum + Number(item.rating || 0), 0) / ratingCount
        : Number(user?.rating || user?.score || 5);

    const renderRatingStars = () => (
        <View style={styles.ratingStars}>
            {[1, 2, 3, 4, 5].map((star) => (
                <MaterialCommunityIcons
                    key={star}
                    name={star <= Math.round(ratingAverage) ? "star" : "star-outline"}
                    size={20}
                    color={star <= Math.round(ratingAverage) ? theme.colors.warning : theme.colors.outline}
                />
            ))}
        </View>
    );

    const handleLogout = () => {
        setShowLogoutDialog(false);
        logout();
    };

    const handleSendComplaint = async (reason) => {
        setComplaintModalVisible(false);
        setIsSendingComplaint(true);
        try {
            const { ok: isSuccessful, data } = await submitComplaint({
                subject: COMPLAINT_SUBJECT,
                description: reason,
            });
            if (isSuccessful) {
                showAlert("Enviado", COMPLAINT_SENT_MESSAGE, "success");
            } else {
                showAlert("Error", getApiErrorMessage(data, COMPLAINT_FALLBACK_ERROR), "error");
            }
        } catch (complaintError) {
            console.error("Error al enviar queja:", complaintError);
            showAlert("Error", CONNECTION_ERROR_MESSAGE, "error");
        } finally {
            setIsSendingComplaint(false);
        }
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]} edges={['top']}>
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Header Profile Section */}
                <View style={styles.profileHeader}>
                    <View style={[styles.avatarGlow, { borderColor: theme.colors.primary }]}>
                        <Avatar.Text
                            size={68}
                            label={getUserInitials(user?.name || user?.nombre, "U")} 
                            style={[styles.avatar, { backgroundColor: theme.colors.primary }]}
                            labelStyle={styles.avatarLabel}
                        />
                    </View>
                    <Text variant="headlineSmall" style={[styles.userName, { color: theme.colors.onSurface }]}>
                        {user?.name || user?.nombre || "Usuario"}
                    </Text>
                    <View style={[styles.roleBadge, { backgroundColor: theme.colors.primary + '15' }]}>
                        <MaterialCommunityIcons 
                            name={isUserDriver(user) ? 'steering' : 'account'} 
                            size={14} 
                            color={theme.colors.primary} 
                            style={{ marginRight: 6 }} 
                        />
                        <Text style={[styles.roleText, { color: theme.colors.primary }]}>
                            {(user?.rol || user?.role || "Pasajero").toUpperCase()}
                        </Text>
                    </View>
                    <View style={styles.profileRating}>
                        {renderRatingStars()}
                        <Text style={[styles.profileRatingText, { color: theme.colors.onSurfaceVariant }]}>
                            {ratingAverage.toFixed(1)} · {ratingCount || 0} calificaciones
                        </Text>
                    </View>
                </View>

                {/* Profile Details Card */}
                <Card style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outline }]}>
                    <Card.Content style={styles.cardContent}>
                        <Text variant="titleMedium" style={styles.sectionTitle}>
                            Información Personal
                        </Text>
                        <List.Item
                            title="Correo electrónico"
                            description={user?.email || user?.correo || "-"}
                            left={(props) => <MaterialCommunityIcons name="email-outline" size={24} color={theme.colors.primary} style={styles.listIcon} />}
                        />
                        <Divider style={styles.divider} />
                        <List.Item
                            title="Fecha de ingreso"
                            description={user?.created_at ? new Date(user.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : (user?.ingreso || "-")}
                            left={(props) => <MaterialCommunityIcons name="calendar-month-outline" size={24} color={theme.colors.primary} style={styles.listIcon} />}
                        />
                    </Card.Content>
                </Card>

                {/* Settings & Preferences Card */}
                <Card style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outline }]}>
                    <Card.Content style={styles.cardContent}>
                        <Text variant="titleMedium" style={styles.sectionTitle}>
                            Preferencias
                        </Text>
                        <List.Item
                            title="Tema oscuro"
                            description="Activa o desactiva el modo nocturno"
                            left={(props) => <MaterialCommunityIcons name="theme-light-dark" size={24} color={theme.colors.primary} style={styles.listIcon} />}
                            right={() => <Switch value={isDarkTheme} onValueChange={toggleTheme} color={theme.colors.primary} />}
                        />
                    </Card.Content>
                </Card>

                {/* Acciones de Rol (Conductor / Pasajero) */}
                <Card style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outline }]}>
                    <Card.Content style={styles.cardContent}>
                        <Text variant="titleMedium" style={styles.sectionTitle}>
                            Acciones
                        </Text>
                        
                        {isUserDriver(user) ? (
                            <List.Item
                                title={isWaitingDisconnect ? "Desconexión Solicitada..." : "Solicitar Desconexión"}
                                description="Pide permiso al administrador para salir de línea"
                                left={(props) => <MaterialCommunityIcons name="power-plug-off" size={24} color={theme.colors.error} style={styles.listIcon} />}
                                onPress={() => !isWaitingDisconnect && setDisconnectModalVisible(true)}
                            />
                        ) : (
                            <List.Item
                                title={isSendingComplaint ? "Enviando queja..." : "Reportar una Queja"}
                                description="Envía un reporte sobre tu experiencia"
                                left={(props) => <MaterialCommunityIcons name="alert-octagon-outline" size={24} color={theme.colors.warning} style={styles.listIcon} />}
                                onPress={() => !isSendingComplaint && setComplaintModalVisible(true)}
                            />
                        )}
                    </Card.Content>
                </Card>

                {/* Logout Button */}
                <Button
                    mode="outlined"
                    onPress={() => setShowLogoutDialog(true)}
                    icon="logout"
                    textColor={theme.colors.error}
                    style={[styles.logoutButton, { borderColor: theme.colors.error + '40' }]}
                    contentStyle={styles.logoutButtonContent}
                >
                    Cerrar Sesión
                </Button>

                {/* Dialog Confirm */}
                <AppModal visible={showLogoutDialog} onDismiss={() => setShowLogoutDialog(false)}>
                    <View style={[styles.dialog, { backgroundColor: theme.colors.surface }]}>
                        <View style={[styles.dialogIcon, { backgroundColor: theme.colors.error + '18' }]}>
                            <MaterialCommunityIcons name="alert-circle-outline" color={theme.colors.error} size={34} />
                        </View>
                        <Text style={[styles.dialogTitle, { color: theme.colors.onSurface }]}>¿Cerrar Sesión?</Text>
                        <View style={styles.dialogContent}>
                            <Text style={[styles.dialogText, { color: theme.colors.onSurfaceVariant }]}>
                                ¿Estás seguro de que deseas cerrar sesión en el dispositivo? Tendrás que introducir tus credenciales la próxima vez.
                            </Text>
                        </View>
                        <View style={styles.dialogActions}>
                            <Button
                                onPress={() => setShowLogoutDialog(false)}
                                textColor={theme.colors.onSurfaceVariant}
                                labelStyle={styles.dialogCancelText}
                            >
                                Cancelar
                            </Button>
                            <TouchableOpacity
                                onPress={handleLogout}
                                activeOpacity={0.8}
                                style={[styles.logoutConfirmButton, { backgroundColor: theme.colors.error }]}
                            >
                            <Text style={[styles.logoutConfirmText, { color: theme.colors.onError }]}>Sí, Cerrar Sesión</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </AppModal>

                <ReasonModal
                    visible={disconnectModalVisible}
                    onDismiss={() => setDisconnectModalVisible(false)}
                    title="Motivo de Desconexión"
                    placeholder="Ej. Terminé mi turno, Problema mecánico..."
                    onConfirm={handleRequestDisconnect}
                />

                <ReasonModal
                    visible={complaintModalVisible}
                    onDismiss={() => setComplaintModalVisible(false)}
                    title="Reportar Queja"
                    placeholder="Describe detalladamente tu problema..."
                    onConfirm={handleSendComplaint}
                />
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 24,
    },
    profileHeader: {
        alignItems: 'center',
        marginVertical: 12,
    },
    avatarGlow: {
        borderWidth: 2,
        padding: 4,
        borderRadius: 40,
        ...SHADOWS.MEDIUM,
    },
    avatar: {
        ...SHADOWS.SMALL,
    },
    avatarLabel: {
        fontSize: 27,
        fontWeight: 'bold',
        letterSpacing: 1.5,
    },
    userName: {
        fontWeight: 'bold',
        marginTop: 10,
        marginBottom: 8,
    },
    roleBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
    },
    roleText: {
        fontSize: 12,
        fontWeight: 'bold',
        letterSpacing: 0.5,
    },
    profileRating: {
        alignItems: 'center',
        flexDirection: 'row',
        marginTop: 6,
    },
    profileRatingText: {
        fontSize: 11,
        marginLeft: 6,
    },
    card: {
        borderRadius: BORDER_RADIUS.XL,
        marginBottom: 12,
        ...SHADOWS.SMALL,
        borderWidth: 0,
    },
    cardContent: {
        paddingHorizontal: 8,
        paddingVertical: 6,
    },
    sectionTitle: {
        fontWeight: 'bold',
        marginLeft: 16,
        marginBottom: 8,
        opacity: 0.8,
    },
    listIcon: {
        alignSelf: 'center',
        marginRight: 8,
    },
    divider: {
        marginVertical: 4,
        opacity: 0.5,
    },
    ratingStars: {
        flexDirection: "row",
        gap: 3,
    },
    logoutButton: {
        marginTop: 12,
        borderRadius: BORDER_RADIUS.LG,
        borderWidth: 1,
    },
    logoutButtonContent: {
        paddingVertical: 3,
    },
    dialog: {
        width: '100%',
        maxWidth: 340,
        borderRadius: BORDER_RADIUS.XL,
        padding: 20,
        alignItems: 'center',
    },
    dialogIcon: {
        width: 64,
        height: 64,
        borderRadius: 32,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 10,
    },
    dialogTitle: {
        textAlign: 'center',
        fontWeight: 'bold',
    },
    dialogText: {
        textAlign: 'center',
        opacity: 0.8,
    },
    dialogContent: {
        marginTop: 10,
        marginBottom: 16,
    },
    dialogActions: {
        flexDirection: 'row',
        width: '100%',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: 8,
    },
    dialogCancelText: {
        fontSize: 13,
        fontWeight: '600',
    },
    logoutConfirmButton: {
        borderRadius: BORDER_RADIUS.MD,
        minHeight: 40,
        paddingHorizontal: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    logoutConfirmText: {
        fontSize: 13,
        fontWeight: 'bold',
        color: '#FFFFFF',
    },
});
