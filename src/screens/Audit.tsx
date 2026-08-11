import { useState } from "react";
import { Pressable, Switch } from "react-native";
import { Box, HStack, Text, VStack } from "@gluestack-ui/themed";
import { ArrowLeft, Check } from "lucide-react-native";
import { useNavigation } from "@react-navigation/native";
import { AppNavigatorRoutesProps } from "@routes/app.routes";
import { Button } from "@components/Button";

type AuditType = {
    label: string;
    value: boolean;
};

export function Audit() {
    const navigation = useNavigation<AppNavigatorRoutesProps>();

    const [auditTypes, setAuditTypes] = useState<AuditType[]>([
        { label: "Coleta", value: true },
        { label: "Reabastecimento", value: true },
        { label: "Apenas Visita", value: true },
    ]);

    const [message, setMessage] = useState("Nenhum erro encontrado!");

    function toggleAuditType(index: number) {
        setAuditTypes((previousTypes) =>
            previousTypes.map((item, itemIndex) =>
                itemIndex === index ? { ...item, value: !item.value } : item
            )
        );
    }

    function handleRunAudit() {
        setMessage("Nenhum erro encontrado!");
    }

    function handleNetworkTest() {
        setMessage("Teste de rede executado com sucesso!");
    }

    return (
        <VStack flex={1} bg="$green100">
            <Box
                bg="$green500"
                pb="$6"
                pt="$16"
                alignItems="center"
                justifyContent="center"
            >
                <Pressable
                    onPress={() => navigation.goBack()}
                    style={{
                        position: "absolute",
                        left: 24,
                        bottom: 22,
                    }}
                >
                    <ArrowLeft color="#FFFFFF" size={24} />
                </Pressable>

                <Text color="$primary000" fontSize="$xl" fontFamily="$heading">
                    Auditoria
                </Text>
            </Box>

            <VStack flex={1} px="$8" py="$6" justifyContent="center">
                <Box
                    borderWidth={1}
                    borderColor="$gray400"
                    borderRadius="$lg"
                    p="$4"
                    bg="$white"
                >
                    <Text color="$gray500" fontSize="$md" fontFamily="$heading" mb="$4">
                        Tipos de Auditoria
                    </Text>

                    {auditTypes.map((item, index) => (
                        <HStack
                            key={item.label}
                            alignItems="center"
                            justifyContent="space-between"
                            mb="$3"
                        >
                            <Text color="$gray500" fontSize="$sm">
                                {item.label}
                            </Text>

                            <Switch
                                value={item.value}
                                onValueChange={() => toggleAuditType(index)}
                            />
                        </HStack>
                    ))}
                </Box>

                <Box mt="$5">
                    <Button title="Executar Auditoria" onPress={handleRunAudit} />
                </Box>

                <VStack alignItems="center" mt="$8">
                    <Box
                        w={96}
                        h={96}
                        borderWidth={2}
                        borderColor="$green400"
                        borderRadius="$full"
                        alignItems="center"
                        justifyContent="center"
                    >
                        <Check color="#00B37E" size={64} />
                    </Box>

                    <Text color="$gray500" fontSize="$sm" mt="$5" mb="$5">
                        {message}
                    </Text>
                </VStack>

                <Pressable onPress={handleNetworkTest}>
                    <Box
                        h="$14"
                        bg="$green400"
                        borderRadius="$sm"
                        alignItems="center"
                        justifyContent="center"
                    >
                        <Text color="$white" fontFamily="$heading" fontSize="$sm">
                            Teste de rede
                        </Text>
                    </Box>
                </Pressable>
            </VStack>
        </VStack>
    );
}
