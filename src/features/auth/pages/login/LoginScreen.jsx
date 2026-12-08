import { View, StyleSheet, Platform, KeyboardAvoidingView, ScrollView } from "react-native";
import { TextInput, Button, Text, Snackbar, Card, useTheme } from "react-native-paper";
import { FontAwesome } from "@expo/vector-icons";
import { useAppContext } from "../../../../shared/contexts/AppContext";
import { useState } from "react";
import { ROUTES } from "../../../../core/constants/routes";
import { renderButtonSpinner } from "../../../../shared/components/ButtonSpinner";

const MAINTENANCE_ALERT_TITLE = "Vehículo en mantenimiento";
const MAINTENANCE_FALLBACK_MESSAGE = "Tu vehículo asignado está en mantenimiento. Podrás ingresar para realizar labores alternas.";

export default function LoginScreen({ navigation }) {
    const { login, showAlert } = useAppContext();
    const theme = useTheme();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const [secureTextEntry, setSecureTextEntry] = useState(true);

    const handleLogin = async () => {
        if (!email || !password) {
            setError("Todos los campos son obligatorios.");
            return;
        }
        setLoading(true);
        const result = await login(email, password);
        setLoading(false);
        if (!result.success) {
            setError(result.error || "Error de autenticación");
            return;
        }
        if (result.user && result.user.vehicle_maintenance) {
            // The app's own dialog, not window.alert: on web the latter is the browser's native box.
            showAlert(MAINTENANCE_ALERT_TITLE, result.user.message || MAINTENANCE_FALLBACK_MESSAGE, "warning");
        }
    };

    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            style={[styles.container, { backgroundColor: theme.colors.background }]}
        >
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                <View style={styles.headerContainer}>
                    <View style={[styles.iconContainer, { backgroundColor: theme.colors.primaryContainer }]}>
                        <FontAwesome name="user" size={32} color={theme.colors.primary} />
                    </View>
                    <Text variant="displaySmall" style={[styles.title, { color: theme.colors.primary }]}>Iniciar sesión</Text>
                    <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, marginTop: 8 }}>Accede a tu cuenta</Text>
                </View>

                <Card style={styles.card}>
                    <Card.Content>
                        <TextInput
                            label="Correo"
                            mode="outlined"
                            value={email}
                            onChangeText={setEmail}
                            style={styles.input}
                            autoCapitalize="none"
                            keyboardType="email-address"
                            left={<TextInput.Icon icon="email" />}
                        />
                        <TextInput
                            label="Contraseña"
                            mode="outlined"
                            value={password}
                            onChangeText={setPassword}
                            style={styles.input}
                            secureTextEntry={secureTextEntry}
                            left={<TextInput.Icon icon="lock" />}
                            right={<TextInput.Icon
                                icon={secureTextEntry ? 'eye' : 'eye-off'}
                                onPress={() => setSecureTextEntry(!secureTextEntry)}
                            />
                            }
                        />
                        <Button
                            mode="contained"
                            icon={loading ? renderButtonSpinner : undefined}
                            onPress={handleLogin}
                            style={styles.button}
                        >
                            Entrar
                        </Button>

                        <View style={styles.registerFooter}>
                            <Text variant="bodyMedium">¿No tienes una cuenta?</Text>
                            <Button mode="text" compact onPress={() => navigation.navigate(ROUTES.REGISTER)}>
                                Registrarse
                            </Button>
                        </View>
                            <View style={styles.backFooter}>
                                <Button mode="text" compact onPress={() => navigation.navigate(ROUTES.WELCOME)}>
                                    ← Volver a Inicio
                                </Button>
                            </View>
                    </Card.Content>
                </Card>
            </ScrollView>
            <Snackbar
                visible={!!error}
                onDismiss={() => setError("")}
                duration={3000}
            >
                {error}
            </Snackbar>
        </KeyboardAvoidingView>
    );
}
const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
        justifyContent: 'center',
        padding: 16,
    },
    headerContainer: {
        marginBottom: 16,
        alignItems: 'center',
    },
    iconContainer: {
        width: 64,
        height: 64,
        borderRadius: 32,
        justifyContent: 'center',
        alignItems: 'center',
    },
    title: {
        fontSize: 26,
        fontWeight: 'bold',
        marginBottom: 8,
        textAlign: 'center',
        color: '#144985',
    },
    card: {
        elevation: 4,
        borderRadius: 16,
    },
    input: {
        marginBottom: 10,
    },
    button: {
        marginTop: 8,
        borderRadius: 8,
        paddingVertical: 2,
    },
    registerFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 12,
    },
    backFooter: {
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 4,
    }
});
